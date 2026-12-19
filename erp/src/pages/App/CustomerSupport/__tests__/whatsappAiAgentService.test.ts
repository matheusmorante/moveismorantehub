import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  maybeTriggerWhatsAppAiAgent,
  isPhoneNumberAuthorizedForTesting,
  clearProcessedMessagesCache,
  markConversationInFlight,
  detectCustomerSituation,
  enforceMandatoryPhrases,
  retrieveRelevantKnowledge,
  findApplicableWorkflow,
  type InboundMessageParams,
  type WhatsAppAiAgentDependencies,
} from '@/pages/utils/customerSupport/whatsappAiAgent/whatsappAiAgentService';
import type { WhatsAppAiAgentConfig } from '@/pages/utils/settings/types';
import { registerWhatsAppAiAgentScenariosCases } from './whatsapp-ai-agent-cases/whatsappAiAgentScenariosCases';
import { registerWhatsAppAiAgentRulesAndModesCases } from './whatsapp-ai-agent-cases/whatsappAiAgentRulesAndModesCases';

const openAiTextResponse = (text: string) => new Response(JSON.stringify({
  output_text: text,
  output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
  usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
}), { status: 200, headers: { 'Content-Type': 'application/json' } });

const openAiToolCallResponse = (name: string, args: Record<string, unknown>) => new Response(JSON.stringify({
  output: [{ type: 'function_call', call_id: 'call_test', name, arguments: JSON.stringify(args) }],
  usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
}), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('Central de Atendimento WhatsApp — Agente de IA Comercial (Lizandro)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearProcessedMessagesCache();
  });

  const baseAuthorizedConfig: WhatsAppAiAgentConfig = {
    enabled: true,
    testMode: true,
    testPhoneNumbers: ['5541999998888', '41988887777'],
    systemPrompt: 'Você é Seu Lizandro...',
    enabledTools: [
      'buscarProdutos',
      'obterDetalhesProduto',
      'listarCategoriasECaracteristicasProduto',
      'obterInformacoesComerciaisLoja',
      'consultarMeusPedidos',
      'encaminharParaAtendimentoHumano',
    ],
  };

  const sampleInbound: InboundMessageParams = {
    conversationId: 'conv-test-01',
    messageId: 'msg-in-01',
    from: '5541999998888',
    contactPhoneE164: '+5541999998888',
    contactProfile: 'Cliente Teste',
    text: 'Olá, vocês têm guarda-roupa?',
    wamid: 'wamid.test.001',
    businessPhoneNumberId: 'phone-biz-123',
  };

  const createMockSupabase = (overrides?: {
    config?: Partial<WhatsAppAiAgentConfig> | null;
    conversation?: any;
    products?: any[];
    orders?: any[];
  }) => {
    const activeConfig =
      overrides?.config === null
        ? null
        : { ...baseAuthorizedConfig, ...(overrides?.config || {}) };

    const convData = overrides?.conversation !== undefined
      ? overrides.conversation
      : {
          id: 'conv-test-01',
          assigned_to: null,
          is_archived: false,
          tags: [],
          customer_id: 'cust-123',
          contact_phone: '+5541999998888',
        };

    const insertedMessages: any[] = [];
    const conversationUpdates: any[] = [];

    const mockSupabase: any = {
      _insertedMessages: insertedMessages,
      _conversationUpdates: conversationUpdates,
      rpc: vi.fn(async (name: string, args: any) => {
        if (name === 'customer_support_outside_window_quota') {
          return { data: { allowed: true, exempt: true, reservation_id: null }, error: null };
        }
        if (name === 'customer_support_acquire_ai_turn') {
          return {
            data: {
              acquired: true,
              turn_id: `turn-${args.p_conversation_id}`,
              lock_token: `lock-${args.p_conversation_id}`,
            },
            error: null,
          };
        }
        if (name === 'customer_support_complete_ai_turn') {
          return { data: { success: true, has_pending: false, pending_count: 0 }, error: null };
        }
        if (name === 'customer_support_reserve_ai_quota') {
          return { data: { allowed: true, reservation_id: `reservation-${args.p_module_source}` }, error: null };
        }
        if (name === 'record_ai_token_usage') {
          return { data: { log_id: 'usage-log-test', reservation_committed: true }, error: null };
        }
        if (name === 'customer_support_prepare_ai_dispatch') {
          return { data: { allowed: true, dispatch_id: `dispatch-${args.p_conversation_id}` }, error: null };
        }
        if (name === 'customer_support_record_ai_dispatch_outcome') {
          return { data: true, error: null };
        }
        if (name === 'customer_support_record_ai_handoff') {
          conversationUpdates.push({ tags: ['atendimento_humano'], ai_status: 'needs_human' });
          return { data: true, error: null };
        }
        if (name === 'release_ai_reservation') return { data: true, error: null };
        return { data: null, error: null };
      }),
      from: vi.fn((table: string) => {
        if (table === 'settings') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: activeConfig ? { data: { whatsappAiAgent: activeConfig, whatsappConfig: { accessToken: 'meta-token-test', phoneNumberId: 'phone-biz-123' } } } : null,
              error: null,
            }),
          };
        }
        if (table === 'whatsapp_conversations') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: convData,
              error: null,
            }),
            update: vi.fn((payload: any) => {
              conversationUpdates.push(payload);
              return {
                eq: vi.fn().mockResolvedValue({ error: null }),
              };
            }),
          };
        }
        if (table === 'whatsapp_messages') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({
              data: [
                {
                  direction: 'inbound',
                  message_type: 'text',
                  text_content: 'Olá, vocês têm guarda-roupa?',
                  raw_payload: {},
                  timestamp: new Date().toISOString(),
                },
              ],
              error: null,
            }),
            insert: vi.fn((payload: any) => {
              insertedMessages.push(payload);
              return Promise.resolve({ error: null });
            }),
          };
        }
        if (table === 'product_variations') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            or: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({ data: [], error: null }),
          };
        }
        if (table === 'products') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            gt: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            ilike: vi.fn().mockReturnThis(),
            filter: vi.fn().mockReturnThis(),
            or: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({
              data: overrides?.products ?? [
                {
                  id: 'prod-01',
                  code: 'GR-MADRI',
                  sku: 'GR-MADRI-01',
                  name: 'Guarda-Roupa Madri 6 Portas',
                  unit_price: 1299.9,
                  promo_price: 1199.9,
                  stock: 3,
                  category: 'Guarda-Roupas',
                },
              ],
              error: null,
            }),
            maybeSingle: vi.fn().mockResolvedValue({
              data: overrides?.products?.[0] ?? null,
              error: null,
            }),
          };
        }
        if (table === 'orders') {
          return {
            select: vi.fn().mockReturnThis(),
            or: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({
              data: overrides?.orders ?? [
                {
                  id: 'order-01',
                  order_number: 1050,
                  status: 'confirmed',
                  order_type: 'sale',
                  total_amount: 1199.9,
                  scheduled_date: '2026-11-15',
                  delivery_method: 'Entrega Própria',
                  items: [{ name: 'Guarda-Roupa Madri', quantity: 1 }],
                },
              ],
              error: null,
            }),
          };
        }
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }),
    };

    return mockSupabase;
  };

  const createMockDependencies = (overrides?: Partial<WhatsAppAiAgentDependencies>): WhatsAppAiAgentDependencies => {
    return {
      openAiApiKey: 'mock-openai-key',
      whatsappAccessToken: 'mock-meta-token',
      fetchGemini: vi.fn(),
      fetchOpenAi: vi.fn().mockResolvedValue(
        openAiTextResponse('Olá! Temos sim o Guarda-Roupa Madri 6 Portas com montagem própria inclusa.')
      ),
      fetchMeta: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          messages: [{ id: 'wamid.outbound.meta.001' }],
        }),
      }),
      now: () => new Date('2026-11-08T15:00:00.000Z'),
      ...overrides,
    };
  };

  const ctx = {
    baseAuthorizedConfig,
    sampleInbound,
    createMockSupabase,
    createMockDependencies,
    openAiTextResponse,
    openAiToolCallResponse,
  };
  registerWhatsAppAiAgentScenariosCases(ctx);
  registerWhatsAppAiAgentRulesAndModesCases(ctx);
});
