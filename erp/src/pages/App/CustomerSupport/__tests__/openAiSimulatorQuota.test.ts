import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ reserve: vi.fn(), release: vi.fn(), record: vi.fn() }));
vi.mock('../../../../../api/_lib/authenticatedErpRequest.js', () => ({
  authenticateErpRequest: vi.fn(async () => ({ userDb: {} })),
}));
vi.mock('../../../../../api/_lib/secureIntegrations/aiQuotaBridge.js', () => ({
  checkAiQuotaOrReject: mocks.reserve, releaseAiReservationSafe: mocks.release,
  recordAiUsageTokensSafe: mocks.record,
}));
import {
  clearOpenAiHandlerCaches,
  handleOpenAi,
} from '../../../../../api/_lib/secureIntegrations/handlers/openAiHandler.js';

beforeEach(() => {
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  clearOpenAiHandlerCaches();
  mocks.reserve.mockReset().mockResolvedValue({ allowed: true, reservationId: 'reservation' });
  mocks.record.mockReset().mockResolvedValue(true);
  mocks.release.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const request = (overrides?: Record<string, any>) => ({
  method: 'POST',
  body: {
    action: 'responses',
    moduleSource: 'whatsapp_ai_simulator',
    request: { model: 'gpt-6-luna', input: 'oi', max_output_tokens: 5000, ...overrides },
  },
}) as any;
const response = () => {
  const res: any = { status: vi.fn(() => res), json: vi.fn((data) => data) };
  return res;
};

it('mantém a reserva quando a rede cai sem confirmar se a OpenAI processou o pedido', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('rede indisponível')));
  const res = response();
  await handleOpenAi(request(), res);
  expect(res.status).toHaveBeenCalledWith(502);
  expect(mocks.reserve).toHaveBeenCalledOnce();
  expect(mocks.release).not.toHaveBeenCalled();
  expect(mocks.record).not.toHaveBeenCalled();
});

it('limita a saída, repassa prompt_cache_key válido e registra o consumo confirmado da simulação', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({
    output_text: 'Olá', usage: { input_tokens: 9, output_tokens: 5 },
  }) });
  vi.stubGlobal('fetch', fetchMock);
  const res = response();
  await handleOpenAi(request({ prompt_cache_key: 'morante:whatsapp_ai_agent:tools:v1' }), res);
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body.max_output_tokens).toBe(2048);
  expect(body.prompt_cache_key).toBe('morante:whatsapp_ai_agent:tools:v1');
  expect(mocks.reserve.mock.calls[0][3]).toBeGreaterThanOrEqual(3072);
  expect(mocks.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    promptTokens: 9, completionTokens: 5, reservationId: 'reservation',
  }));
  expect(res.status).toHaveBeenCalledWith(200);
});

it('reaproveita cache server-side de embeddings em lote parcial e total sem consumir cota nem chamar a OpenAI', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        object: 'list',
        model: 'text-embedding-3-small',
        data: [
          { object: 'embedding', index: 0, embedding: [0.1, 0.2] },
          { object: 'embedding', index: 1, embedding: [0.3, 0.4] },
        ],
        usage: { prompt_tokens: 12, total_tokens: 12 },
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        object: 'list',
        model: 'text-embedding-3-small',
        data: [{ object: 'embedding', index: 0, embedding: [0.5, 0.6] }],
        usage: { prompt_tokens: 6, total_tokens: 6 },
      }),
    });
  vi.stubGlobal('fetch', fetchMock);

  // 1) Lote com texto duplicado: envia apenas 2 textos únicos à OpenAI
  const res1 = response();
  await handleOpenAi(
    {
      method: 'POST',
      body: {
        action: 'embeddings',
        moduleSource: 'inbound_invoices',
        request: {
          model: 'text-embedding-3-small',
          input: ['Roupeiro 6P Branco', 'Cômoda 4G', 'roupeiro 6p branco'],
        },
      },
    } as any,
    res1
  );
  expect(res1.status).toHaveBeenCalledWith(200);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).input).toEqual(['Roupeiro 6P Branco', 'Cômoda 4G']);
  expect(res1.json.mock.calls[0][0].data.map((row: any) => row.embedding)).toEqual([
    [0.1, 0.2],
    [0.3, 0.4],
    [0.1, 0.2],
  ]);

  // 2) Hit 100% no cache server-side: não chama OpenAI nem reserva cota
  const res2 = response();
  await handleOpenAi(
    {
      method: 'POST',
      body: {
        action: 'embeddings',
        moduleSource: 'inbound_invoices',
        request: { model: 'text-embedding-3-small', input: 'ROUPEIRO 6P BRANCO' },
      },
    } as any,
    res2
  );
  expect(res2.status).toHaveBeenCalledWith(200);
  expect(res2.json.mock.calls[0][0].cached).toBe(true);
  expect(res2.json.mock.calls[0][0].data[0].embedding).toEqual([0.1, 0.2]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(mocks.reserve).toHaveBeenCalledTimes(1);

  // 3) Hit parcial: consulta OpenAI apenas para o texto inédito e mescla na ordem original
  const res3 = response();
  await handleOpenAi(
    {
      method: 'POST',
      body: {
        action: 'embeddings',
        moduleSource: 'inbound_invoices',
        request: {
          model: 'text-embedding-3-small',
          input: ['Cômoda 4G', 'Mesa Jantar 6 Cadeiras'],
        },
      },
    } as any,
    res3
  );
  expect(res3.status).toHaveBeenCalledWith(200);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body).input).toEqual(['Mesa Jantar 6 Cadeiras']);
  expect(res3.json.mock.calls[0][0].data.map((row: any) => row.embedding)).toEqual([
    [0.3, 0.4],
    [0.5, 0.6],
  ]);
});
