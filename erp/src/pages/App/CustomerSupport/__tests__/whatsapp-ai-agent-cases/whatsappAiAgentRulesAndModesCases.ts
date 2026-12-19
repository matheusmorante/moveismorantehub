import { describe, it, expect, vi } from 'vitest';
import {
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

export function registerWhatsAppAiAgentRulesAndModesCases({
  baseAuthorizedConfig,
  sampleInbound,
  createMockSupabase,
  createMockDependencies,
  openAiTextResponse,
  openAiToolCallResponse,
}: WhatsAppAiAgentCaseContext) {
  describe('Motor de Regras, Situações, Conhecimento Confiável e Modos de Operação', () => {
    it('detectCustomerSituation identifica corretamente intenções e situações por palavras-chave', () => {
      const paymentQuery = detectCustomerSituation('Vocês parcelam no cartão em até quantas vezes sem juros?');
      expect(paymentQuery.situation?.situationKey).toBe('consulta_formas_pagamento');
      expect(paymentQuery.matchedKeywords.length).toBeGreaterThan(0);

      const deliveryQuery = detectCustomerSituation('Qual o valor do frete e o prazo de entrega para Colombo?');
      expect(deliveryQuery.situation?.situationKey).toBe('duvida_entrega');

      const handoffQuery = detectCustomerSituation('Quero falar com um atendente humano por favor');
      expect(handoffQuery.situation?.situationKey).toBe('solicitacao_atendente');
      expect(handoffQuery.situation?.action).toBe('handoff_human');

      const complaintQuery = detectCustomerSituation('O guarda-roupa chegou com defeito e peça riscada');
      expect(complaintQuery.situation?.situationKey).toBe('reclamacao_avaria');
      expect(complaintQuery.situation?.action).toBe('handoff_human');

      const storeQuery = detectCustomerSituation('Onde fica a loja física de vocês e qual o horário de sábado?');
      expect(storeQuery.situation?.situationKey).toBe('horario_localizacao');
    });

    it('enforceMandatoryPhrases anexa deterministicamente frases obrigatórias quando omitidas pela IA', () => {
      const mandatory = ['Parcelamos em até 10x sem juros no cartão ou com desconto especial à vista no Pix!'];
      const incompleteResponse = 'Temos sofás retráteis lindos a partir de R$ 1.500.';

      const result = enforceMandatoryPhrases(incompleteResponse, mandatory);
      expect(result.text).toContain(incompleteResponse);
      expect(result.text).toContain(mandatory[0]);
      expect(result.enforcedPhrases).toContain(mandatory[0]);

      // Se a resposta já continha a frase, não duplica
      const completeResponse = `Temos sofás lindos. Parcelamos em até 10x sem juros no cartão ou com desconto especial à vista no Pix! Venha conferir.`;
      const result2 = enforceMandatoryPhrases(completeResponse, mandatory);
      expect(result2.enforcedPhrases.length).toBe(0);
      expect(result2.text).toBe(completeResponse);
    });

    it('retrieveRelevantKnowledge prioriza artigos oficiais de acordo com a situação e termos pesquisados', () => {
      const articles = retrieveRelevantKnowledge('como funciona a taxa de entrega e prazo', 'duvida_entrega');
      expect(articles.length).toBeGreaterThan(0);
      expect(articles[0].category).toBe('politica_entrega');
      expect(articles[0].title).toContain('Frete');

      const paymentArticles = retrieveRelevantKnowledge('parcelamento no cartao', 'consulta_formas_pagamento');
      expect(paymentArticles[0].category).toBe('pagamentos');
    });

    it('findApplicableWorkflow seleciona o fluxo de atendimento correspondente à situação', () => {
      const paymentWf = findApplicableWorkflow('consulta_formas_pagamento');
      expect(paymentWf?.workflowKey).toBe('compra');

      const handoffWf = findApplicableWorkflow('solicitacao_atendente');
      expect(handoffWf?.workflowKey).toBe('humano');
      expect(handoffWf?.handoffTrigger).toBe(true);

      const complaintWf = findApplicableWorkflow('reclamacao_avaria');
      expect(complaintWf?.workflowKey).toBe('reclamacao');
    });

    it('Modo "humano": encerra sem acionar a OpenAI quando a IA estiver pausada', async () => {
      const mockSupabase = createMockSupabase({
        config: { supportMode: 'humano' },
      });
      const deps = createMockDependencies();

      const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

      expect(result.executed).toBe(false);
      expect(result.reason).toBe('mode_human_only');
      expect(deps.fetchOpenAi).not.toHaveBeenCalled();
      expect(deps.fetchMeta).not.toHaveBeenCalled();
    });

    it('Modo "assistido": grava sugestão no banco para aprovação do atendente e NÃO envia mensagem direta na Meta API', async () => {
      const mockSupabase = createMockSupabase({
        config: { supportMode: 'assistido' },
      });
      const deps = createMockDependencies();

      const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

      expect(result.executed).toBe(true);
      expect(result.supportMode).toBe('assistido');
      expect(result.reason).toBe('assisted_mode_suggested');
      // Não dispara envio direto via WhatsApp Meta
      expect(deps.fetchMeta).not.toHaveBeenCalled();

      // Garante que a mensagem sugerida foi gravada no banco com status 'suggested'
      expect(mockSupabase._insertedMessages.length).toBe(1);
      const inserted = mockSupabase._insertedMessages[0];
      expect(inserted.status).toBe('suggested');
      expect(inserted.raw_payload.is_suggestion).toBe(true);
      expect(inserted.raw_payload.support_mode).toBe('assistido');
    });

    it('executa chamada com o modelo gpt-6-luna (OpenAI) quando provider é openai', async () => {
      const mockSupabase = createMockSupabase({
        config: { provider: 'openai', model: 'gpt-6-luna' },
      });
      const fetchOpenAi = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            output_text: 'Olá! Temos excelentes guarda-roupas disponíveis.',
            output: [{
              type: 'message',
              content: [{ type: 'output_text', text: 'Olá! Temos excelentes guarda-roupas disponíveis.' }],
            }],
            usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const deps = {
        ...createMockDependencies(),
        fetchOpenAi,
        openAiApiKey: 'sk-test-openai',
      };

      const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

      expect(result.executed).toBe(true);
      expect(fetchOpenAi).toHaveBeenCalledTimes(1);
      expect(fetchOpenAi).toHaveBeenCalledWith(
        'https://api.openai.com/v1/responses',
        expect.objectContaining({
          body: expect.stringContaining('"model":"gpt-6-luna"'),
        })
      );
      expect(deps.fetchMeta).toHaveBeenCalledTimes(1);
    });

    it('não chama Gemini nem envia mensagem quando OpenAI falha', async () => {
      const mockSupabase = createMockSupabase({
        config: { provider: 'openai', model: 'gpt-6-luna' },
      });
      const fetchOpenAi = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              message: 'You have no credits remaining.',
              code: 'credit_balance_exhausted',
            },
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const deps = {
        ...createMockDependencies(),
        fetchOpenAi,
        openAiApiKey: 'sk-test-openai',
        geminiApiKey: 'test-gemini-key',
      };

      const result = await maybeTriggerWhatsAppAiAgent(mockSupabase, sampleInbound, deps);

      expect(result.executed).toBe(false);
      expect(fetchOpenAi).toHaveBeenCalledTimes(1);
      expect(deps.fetchGemini).not.toHaveBeenCalled();
      expect(deps.fetchMeta).not.toHaveBeenCalled();
    });

    it('previne execuções concorrentes na mesma conversa quando já houver um turno em andamento', async () => {
      const mockSupabase = createMockSupabase();
      const deps = createMockDependencies();

      // Forja a conversa como em processamento ativo
      markConversationInFlight(sampleInbound.conversationId);

      const result = await maybeTriggerWhatsAppAiAgent(
        mockSupabase,
        {
          ...sampleInbound,
          wamid: 'wamid.parallel.002',
        },
        deps
      );

      expect(result.executed).toBe(false);
      expect(result.reason).toBe('conversation_turn_already_in_flight');
      expect(deps.fetchGemini).not.toHaveBeenCalled();
      expect(deps.fetchMeta).not.toHaveBeenCalled();
    });
  });
}
