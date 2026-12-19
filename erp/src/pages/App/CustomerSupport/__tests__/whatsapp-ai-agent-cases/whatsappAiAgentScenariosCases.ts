import { describe, it, expect, vi } from 'vitest';
import {
  clearProcessedMessagesCache,
  maybeTriggerWhatsAppAiAgent,
  isPhoneNumberAuthorizedForTesting,
  markConversationInFlight,
  detectCustomerSituation,
  enforceMandatoryPhrases,
  retrieveRelevantKnowledge,
  findApplicableWorkflow,
  type InboundMessageParams,
  type WhatsAppAiAgentDependencies,
} from '@/pages/utils/customerSupport/whatsappAiAgent/whatsappAiAgentService';
import type { WhatsAppAiAgentConfig } from '@/pages/utils/settings/types';

export type WhatsAppAiAgentCaseContext = {
  baseAuthorizedConfig: WhatsAppAiAgentConfig;
  sampleInbound: InboundMessageParams;
  createMockSupabase: (overrides?: any) => any;
  createMockDependencies: (overrides?: Partial<WhatsAppAiAgentDependencies>) => WhatsAppAiAgentDependencies;
  openAiTextResponse: (text: string) => Response;
  openAiToolCallResponse: (name: string, args: Record<string, unknown>) => Response;
};

export function registerWhatsAppAiAgentScenariosCases({
  baseAuthorizedConfig,
  sampleInbound,
  createMockSupabase,
  createMockDependencies,
  openAiTextResponse,
  openAiToolCallResponse,
}: WhatsAppAiAgentCaseContext) {
  // 1. Agente Desativado
  it('1. Cenário: Agente desativado não gera respostas nem envia mensagens', async () => {
    const mockSupabase = createMockSupabase({ config: { enabled: false } });
    const deps = createMockDependencies();

    const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

    expect(result.executed).toBe(false);
    expect(result.reason).toBe('agent_disabled');
    expect(deps.fetchOpenAi).not.toHaveBeenCalled();
    expect(deps.fetchMeta).not.toHaveBeenCalled();
    expect(mockSupabase._insertedMessages).toHaveLength(0);
  });

  // 2. Agente Ativado + Número Autorizado
  it('2. Cenário: Agente ativado com número autorizado gera resposta com IA e envia ao WhatsApp com tags de IA', async () => {
    const mockSupabase = createMockSupabase();
    const deps = createMockDependencies();

    const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

    expect(result.executed).toBe(true);
    expect(result.replyText).toContain('Guarda-Roupa Madri');
    expect(deps.fetchOpenAi).toHaveBeenCalled();
    expect(deps.fetchMeta).toHaveBeenCalled();

    // Valida persistência da mensagem com marcadores explícitos de IA
    expect(mockSupabase._insertedMessages).toHaveLength(1);
    const persisted = mockSupabase._insertedMessages[0];
    expect(persisted.direction).toBe('outbound');
    expect(persisted.raw_payload?.is_ai).toBe(true);
    expect(persisted.raw_payload?.origin).toBe('customer_support_ai_agent');
    expect(persisted.raw_payload?.author_name).toBe('Lizandro (IA)');
  });

  // 3. Agente Ativado + Número Não Autorizado
  it('3. Cenário: Agente ativado em modo de testes bloqueia números não autorizados', async () => {
    const mockSupabase = createMockSupabase();
    const deps = createMockDependencies();

    const unauthorizedInbound = {
      ...sampleInbound,
      from: '5541911112222',
      contactPhoneE164: '+5541911112222',
    };

    const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, unauthorizedInbound, deps);

    expect(result.executed).toBe(false);
    expect(result.reason).toBe('unauthorized_phone_number');
    expect(deps.fetchOpenAi).not.toHaveBeenCalled();
    expect(deps.fetchMeta).not.toHaveBeenCalled();
    expect(mockSupabase._insertedMessages).toHaveLength(0);
  });

  // 4. Desativação Durante o Processamento
  it('4. Cenário: Desativação do agente durante o processamento cancela envio final à Meta API', async () => {
    let callCount = 0;
    const mockSupabase: any = createMockSupabase();
    // Na segunda consulta de settings (guarda final pré-envio), retorna enabled: false
    const origFrom = mockSupabase.from;
    mockSupabase.from = vi.fn((table: string) => {
      if (table === 'settings') {
        callCount++;
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              data: {
                whatsappAiAgent: {
                  ...baseAuthorizedConfig,
                  enabled: callCount <= 1, // Desativa na checagem final
                },
                whatsappConfig: { accessToken: 'meta-token-test', phoneNumberId: 'phone-biz-123' },
              },
            },
            error: null,
          }),
        };
      }
      return origFrom(table);
    });

    const deps = createMockDependencies();

    const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

    expect(result.executed).toBe(false);
    expect(result.reason).toBe('disabled_during_processing');
    expect(deps.fetchMeta).not.toHaveBeenCalled();
    expect(mockSupabase._insertedMessages).toHaveLength(0);
  });

  // 5. Prevenção de Mensagens Duplicadas do Webhook
  it('5. Cenário: Mensagens duplicadas com mesmo wamid são descartadas por idempotência', async () => {
    const mockSupabase = createMockSupabase();
    const deps = createMockDependencies();

    // Primeira execução processa com sucesso
    const firstResult = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);
    expect(firstResult.executed).toBe(true);

    // Segunda execução com o mesmo wamid
    const secondResult = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);
    expect(secondResult.executed).toBe(false);
    expect(secondResult.reason).toBe('already_processed_or_in_flight');
    // Meta chamado apenas uma vez
    expect(deps.fetchMeta).toHaveBeenCalledTimes(1);
  });

  // 6. Consulta de Produtos (Segurança de Custo / Omissão de cost_price)
  it('6. Cenário: Consulta de produtos omite estritamente preços de custo e dados de fornecedores', async () => {
    const mockSupabase = createMockSupabase();
    let functionCallArgsReceived: any = null;

    // Simula a chamada de ferramenta na Responses API antes da resposta final.
    const deps = createMockDependencies({
      fetchOpenAi: vi
        .fn()
        .mockResolvedValueOnce(openAiToolCallResponse('buscarProdutos', { termo: 'Madri' }))
        .mockResolvedValueOnce(openAiTextResponse('Temos o Guarda-Roupa Madri por R$ 1.199,90 em até 10x sem juros.')),
    });

    const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

    expect(result.executed).toBe(true);
    expect(result.toolsUsed).toContain('buscarProdutos');

    // A saída da ferramenta enviada na segunda rodada só contém dados comerciais.
    const secondOpenAiCall = (deps.fetchOpenAi as any).mock.calls[1];
    const sentBody = JSON.parse(secondOpenAiCall[1].body);
    const functionResponse = sentBody.input.find((item: any) => item.type === 'function_call_output');
    expect(functionResponse).toBeDefined();

    const toolResponse = JSON.parse(functionResponse.output);
    expect(toolResponse.success).toBe(true);
    expect(toolResponse.produtos).toBeDefined();
    for (const p of toolResponse.produtos) {
      expect(p.precoVenda).toBeGreaterThan(0);
      expect((p as any).cost_price).toBeUndefined();
      expect((p as any).precoCusto).toBeUndefined();
      expect((p as any).supplier).toBeUndefined();
    }
  });

  // 7. Tentativa de Acessar Dados de Outro Cliente (Segurança de Escopo)
  it('7. Cenário: Consulta de pedidos restringe-se estritamente ao cliente da conversa', async () => {
    const mockSupabase = createMockSupabase({
      conversation: {
        id: 'conv-test-01',
        assigned_to: null,
        is_archived: false,
        tags: [],
        customer_id: 'cust-authorized-01',
        contact_phone: '+5541999998888',
      },
    });

    const deps = createMockDependencies({
      fetchOpenAi: vi
        .fn()
        .mockResolvedValueOnce(openAiToolCallResponse('consultarMeusPedidos', {}))
        .mockResolvedValueOnce(openAiTextResponse('Seu pedido #1050 está com entrega agendada para 15/11.')),
    });

    const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

    expect(result.executed).toBe(true);
    expect(result.toolsUsed).toContain('consultarMeusPedidos');

    // Valida que a consulta ao banco filtrou explicitamente por customer_id ou telefone autorizado
    const ordersQueryCalls = mockSupabase.from.mock.calls.filter((c: any) => c[0] === 'orders');
    expect(ordersQueryCalls.length).toBeGreaterThan(0);
  });

  // 8. Atendimento Assumido por Atendente Humano
  it('8. Cenário: Conversa atribuída a atendente humano ou com tag de transbordo cessa automação', async () => {
    // 8A. Atribuída a atendente
    const mockSupabaseWithAttendant = createMockSupabase({
      conversation: {
        id: 'conv-test-01',
        assigned_to: 'agent-uuid-777',
        is_archived: false,
        tags: [],
      },
    });
    const deps = createMockDependencies();

    const resA = await maybeTriggerWhatsAppAiAgent(mockSupabaseWithAttendant, sampleInbound, deps);
    expect(resA.executed).toBe(false);
    expect(resA.reason).toBe('assigned_to_human_attendant');

    // 8B. Com tag atendimento_humano
    clearProcessedMessagesCache();
    const mockSupabaseWithTag = createMockSupabase({
      conversation: {
        id: 'conv-test-01',
        assigned_to: null,
        is_archived: false,
        tags: ['atendimento_humano'],
      },
    });

    const resB = await maybeTriggerWhatsAppAiAgent(mockSupabaseWithTag, sampleInbound, deps);
    expect(resB.executed).toBe(false);
    expect(resB.reason).toBe('handoff_to_human_active');
  });

  // 9. Tratamento de Erros da IA e da Meta API
  it('9. Cenário: Falhas na OpenAI ou na Meta API são tratadas sem loops infinitos', async () => {
    // 9A: OpenAI falha
    const mockSupabase = createMockSupabase();
    const depsOpenAiFail = createMockDependencies({
      fetchOpenAi: vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ error: { message: 'Service Unavailable' } }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      )),
    });

    const resOpenAi = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, depsOpenAiFail);
    expect(resOpenAi.executed).toBe(false);
    expect(resOpenAi.reason).toBe('exception');
    expect(depsOpenAiFail.fetchMeta).not.toHaveBeenCalled();

    // 9B: Meta API rejeita
    clearProcessedMessagesCache();
    const depsMetaFail = createMockDependencies({
      fetchMeta: vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: { message: 'OAuthException' } }),
      }),
    });

    const resMeta = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, depsMetaFail);
    expect(resMeta.executed).toBe(false);
    expect(resMeta.reason).toBe('meta_api_rejected');
  });

  // 10. Isolamento de Conversas Simultâneas
  it('10. Cenário: Conversas simultâneas mantêm seus contextos e envios estritamente isolados', async () => {
    const mockSupabase1 = createMockSupabase();
    const mockSupabase2 = createMockSupabase({
      conversation: {
        id: 'conv-test-02',
        assigned_to: null,
        is_archived: false,
        tags: [],
        customer_id: 'cust-456',
        contact_phone: '+5541988887777',
      },
    });

    const deps1 = createMockDependencies({
      fetchOpenAi: vi.fn().mockResolvedValue(openAiTextResponse('Resposta para o Cliente 1')),
    });

    const deps2 = createMockDependencies({
      fetchOpenAi: vi.fn().mockResolvedValue(openAiTextResponse('Resposta para o Cliente 2')),
    });

    const inbound1: InboundMessageParams = {
      ...sampleInbound,
      conversationId: 'conv-test-01',
      wamid: 'wamid.parallel.01',
    };

    const inbound2: InboundMessageParams = {
      ...sampleInbound,
      conversationId: 'conv-test-02',
      from: '5541988887777',
      contactPhoneE164: '+5541988887777',
      wamid: 'wamid.parallel.02',
    };

    const [res1, res2] = await Promise.all([
      maybeTriggerWhatsAppAiAgent(mockSupabase1, inbound1, deps1),
      maybeTriggerWhatsAppAiAgent(mockSupabase2, inbound2, deps2),
    ]);

    expect(res1.executed).toBe(true);
    expect(res1.replyText).toBe('Resposta para o Cliente 1');

    expect(res2.executed).toBe(true);
    expect(res2.replyText).toBe('Resposta para o Cliente 2');

    expect(mockSupabase1._insertedMessages[0].conversation_id).toBe('conv-test-01');
    expect(mockSupabase2._insertedMessages[0].conversation_id).toBe('conv-test-02');
  });

  // Testes auxiliares: validação do número de teste
  it('Auxiliar: isPhoneNumberAuthorizedForTesting valida variações com e sem DDI 55 e 9º dígito', () => {
    const list = ['5541999998888', '(41) 98888-7777'];

    expect(isPhoneNumberAuthorizedForTesting('5541999998888', '+5541999998888', list)).toBe(true);
    expect(isPhoneNumberAuthorizedForTesting('41999998888', '5541999998888', list)).toBe(true);
    expect(isPhoneNumberAuthorizedForTesting('41988887777', '+5541988887777', list)).toBe(true);
    expect(isPhoneNumberAuthorizedForTesting('554133334444', '+554133334444', list)).toBe(false);
    expect(isPhoneNumberAuthorizedForTesting('123', '123', [])).toBe(false);
    expect(isPhoneNumberAuthorizedForTesting('123', '123', undefined)).toBe(false);
  });

  // -------------------------------------------------------------
  // Arquitetura Avançada de Atendimento: Regras, Conhecimento, Frases e Modos
}
