import { expect, it, vi } from 'vitest';

export function registerBoundaryErrorAndRetryCases(): void {
  it.each([1, 2] as const)(
    'reconhece 217 do pipeline comum no ambiente %s sem reenviar',
    async (environment) => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          success: false,
          code: 'FISCAL_CONFIRMED_NOT_FOUND',
          state: 'not_found',
          cStat: '217',
          pending: false,
          documentId: 'TEST_AUT_COMMON_DOCUMENT',
          emissionRequestId: 'f19b3e63-6f84-45ea-8c5f-39476d709a3d',
          orderId: 'TEST_AUT_COMMON_ORDER',
          model: '55',
          environment,
          nfeNumber: 102,
          series: '1',
          accessKey: '1'.repeat(44),
        }),
      });
      vi.stubGlobal('fetch', fetchMock);
      const { emitNfeForOrder } = await import('../../nfeService');
      const result = await emitNfeForOrder(
        { id: `TEST_AUT_common-${environment}` } as any,
        environment,
        environment === 1
      );
      expect(result).toMatchObject({
        success: false,
        pending: false,
        hmlConfirmedNotFound: true,
        documentId: 'TEST_AUT_COMMON_DOCUMENT',
        nfeNumber: 102,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
        environment,
        productionConfirmed: environment === 1,
      });
    }
  );
  it('preserva o resultado 217 no retry explícito produtivo', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        success: false,
        code: 'FISCAL_CONFIRMED_NOT_FOUND',
        state: 'not_found',
        cStat: '217',
        pending: false,
        documentId: 'TEST_AUT_ORIGINAL_DOCUMENT',
        environment: 1,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { emitNfeForOrder } = await import('../../nfeService');
    expect(
      await emitNfeForOrder(
        { id: 'TEST_AUT_COMMON_RETRY' } as any,
        1,
        true,
        'TEST_AUT_ORIGINAL_DOCUMENT'
      )
    ).toMatchObject({
      success: false,
      pending: false,
      hmlConfirmedNotFound: true,
      documentId: 'TEST_AUT_ORIGINAL_DOCUMENT',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it.each([400, 409, 422, 500, 502, 503])(
    'trata HTTP %s sem repetir o POST ou trocar a intenção',
    async (status) => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status,
        json: async () => ({ error: 'TEST_AUT_HTTP_FAILURE' }),
      });
      vi.stubGlobal('fetch', fetchMock);
      const { emitNfeForOrder } = await import('../../nfeService');
      const result = await emitNfeForOrder({ id: `TEST_AUT_http-${status}` } as any, 2);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.pending).toBe(status >= 500);
      expect(result.emissionRequestId).toBe(
        JSON.parse(fetchMock.mock.calls[0][1].body).emissionRequestId
      );
    }
  );
  it('mantém tentativa incerta quando a resposta se perde após o envio', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('TEST_AUT_CONNECTION_LOST'));
    vi.stubGlobal('fetch', fetchMock);
    const { emitNfeForOrder } = await import('../../nfeService');
    const result = await emitNfeForOrder({ id: 'TEST_AUT_lost-response' } as any, 2);
    expect(result).toMatchObject({
      success: false,
      pending: true,
      emissionRequestId: expect.any(String),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('não marca falha comprovadamente anterior à reserva/envio como transmissão incerta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          code: 'HML_CERTIFICATE_INVALID',
          numberReserved: false,
          sefazContacted: false,
        }),
      })
    );
    const { emitNfeForOrder } = await import('../../nfeService');
    expect((await emitNfeForOrder({ id: 'TEST_AUT_invalid-certificate' } as any, 2)).pending).toBe(
      false
    );
  });
  it('mantém o documento original quando a resposta do retry se perde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('TEST_AUT_CONNECTION_LOST')));
    const { emitNfeForOrder } = await import('../../nfeService');
    expect(
      await emitNfeForOrder({ id: 'TEST_AUT_retry-loss' } as any, 2, false, 'original-doc')
    ).toMatchObject({ success: false, pending: true, documentId: 'original-doc' });
  });
  it('dois cliques simultâneos usam a mesma intenção', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 502, json: async () => ({ pending: true }) });
    vi.stubGlobal('fetch', fetchMock);
    const { emitNfeForOrder } = await import('../../nfeService');
    await Promise.all([
      emitNfeForOrder({ id: 'TEST_AUT_double-click' } as any, 2),
      emitNfeForOrder({ id: 'TEST_AUT_double-click' } as any, 2),
    ]);
    const bodies = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body));
    expect(bodies[0].emissionRequestId).toBe(bodies[1].emissionRequestId);
  });
  it.each(['244', '209'])(
    'uma rejeição %s confirmada permite nova chave de intenção somente no próximo clique',
    async (cStat) => {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          success: false,
          pending: false,
          cStat,
          documentId: 'rejected-series',
          xMotivo: 'Série incompatível',
        }),
      }));
      vi.stubGlobal('fetch', fetchMock);
      const { emitNfeForOrder } = await import('../../nfeService');
      const order = { id: `TEST_AUT_correction-${cStat}` } as any;
      await emitNfeForOrder(order, 2);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await emitNfeForOrder(order, 2);
      const requests = fetchMock.mock.calls.map((call) =>
        JSON.parse(String((call as unknown as [string, RequestInit])[1].body))
      );
      expect(requests[1].emissionRequestId).not.toBe(requests[0].emissionRequestId);
    },
    15000
  );
  it.each(['244', '209'])(
    'mantém a intenção pendente, mesmo que a resposta mencione %s',
    async (cStat) => {
      const fetchMock = vi.fn(async () => ({
        ok: false,
        json: async () => ({
          success: false,
          pending: true,
          cStat,
          error: 'Resposta inconclusiva',
        }),
      }));
      vi.stubGlobal('fetch', fetchMock);
      const { emitNfeForOrder } = await import('../../nfeService');
      const order = { id: `TEST_AUT_uncertain-${cStat}` } as any;
      await emitNfeForOrder(order, 2);
      await emitNfeForOrder(order, 2);
      const requests = fetchMock.mock.calls.map((call) =>
        JSON.parse(String((call as unknown as [string, RequestInit])[1].body))
      );
      expect(requests[1].emissionRequestId).toBe(requests[0].emissionRequestId);
    }
  );
}
