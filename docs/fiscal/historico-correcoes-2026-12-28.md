# Histórico de correções fiscais — 28/12/2026

## Otimização de chamadas OpenAI compartilhadas pelo gateway e vinculação de NF-e de entrada

> **Escopo e política de produto:** Nenhuma regra tributária, cálculo fiscal, XML NF-e/NFC-e, validação XSD, transmissão SEFAZ, RPC/schema do banco ou snapshot fiscal foi alterado. A política obrigatória de produto de **ausência de CC-e** permanece intacta (`FISCAL-016`), assim como todos os invariantes `FISCAL-001` a `FISCAL-022`. Este registro cumpre a obrigação documental de `AGENTS.md` §2 porque `AiGateway.ts`, `openAiHandler.ts` e serviços auxiliares são compartilhados por `aiFiscalClassificationService.ts` e pelo ranqueamento de itens de NF-e de entrada (`inboundHybridProductScorer.ts`).

### 1. Problema identificado e sintomas observados
- **Loop N+1 de embeddings na conciliação de itens de NF-e de entrada:** Quando `rankAndScoreCandidates(..., { enableEmbeddings: true })` rodava sobre os produtos/variações de um fornecedor, chamava `await getOrComputeEmbedding(targetName)` sequencialmente dentro do loop de candidatos, gerando N+1 requisições HTTP pagas ao endpoint `/v1/embeddings` da OpenAI e múltiplas consultas/gravações de cota no Supabase para cada item da NF.
- **Ausência de cache server-side e de `prompt_cache_key` no proxy OpenAI:** `openAiHandler.ts` encaminhava toda solicitação de embedding diretamente à OpenAI (mesmo textos repetidos) e rejeitava `prompt_cache_key` na lista branca da Responses API, impedindo o aproveitamento do cache de prompt da OpenAI (`cached_tokens`) já previsto em `record_ai_token_usage`.
- **Reserva de cota sem prazo limite (`IA-01`):** `AiQuotaManager.ts` executava contagens e inserções de pré-alocação em `api_usage_logs` sem `withTimeout`, mantendo risco de bloqueio prolongado da UI caso uma consulta ao PostgREST demorasse.
- **Overhead de tokens em chamadas repetidas e visão:** `openAiPayloadBuilder.ts` fixava `max_output_tokens: 2048` mesmo para extrações compactas de catálogo e não enviava `prompt_cache_key`; `aiProductCharacteristicsService.ts` enviava imagens em resolução original sem redimensionamento; `AiGateway.ts` possuía deduplicação apenas em voo, sem cache local de embeddings ou de extrações determinísticas curtas.

### 2. Causa raiz técnica comprovada
- `erp/src/pages/utils/inboundNfe/services/inboundHybridProductScorer.ts` invocava `getOrComputeEmbedding` item a item no laço em vez de consolidar as descrições em uma chamada em lote (`input: string[]`), embora a API `v1/embeddings` e `openAiHandler.ts` já aceitassem vetores de entrada.
- `erp/api/_lib/secureIntegrations/handlers/openAiHandler.ts` restringia as chaves aceitas em `responses` sem incluir `prompt_cache_key` e não possuía cache de embeddings nem resolução parcial de lotes antes de `checkAiQuotaOrReject`.
- `erp/src/services/aiGateway/core/AiQuotaManager.ts` não aplicava `withTimeout` nas operações de contagem/reserva.

### 3. Arquivos modificados
- `erp/api/_lib/secureIntegrations/handlers/openAiHandler.ts`
- `erp/server/secure-api/secure-integrations.cjs` (recompilado via `npm run build:support`)
- `erp/server/customer-support/whatsapp-processor.cjs` (recompilado via `npm run build:support`)
- `erp/server/customer-support/whatsapp-webhook.cjs` (recompilado via `npm run build:support`)
- `erp/server/customer-support/whatsapp-dispatch.cjs` (recompilado via `npm run build:support`)
- `erp/src/services/aiGateway/AiGateway.ts`
- `erp/src/services/aiGateway/core/openAiPayloadBuilder.ts`
- `erp/src/services/aiGateway/core/parseOpenAiResponse.ts`
- `erp/src/services/aiGateway/core/openAiCostCalculator.ts`
- `erp/src/services/aiGateway/core/aiGatewayUsageLogger.ts`
- `erp/src/services/aiGateway/core/AiQuotaManager.ts`
- `erp/src/pages/utils/inboundNfe/services/inboundEmbeddingService.ts`
- `erp/src/pages/utils/inboundNfe/services/inboundHybridProductScorer.ts`
- `erp/src/pages/utils/aiService/aiProductCharacteristicsService.ts`
- `erp/src/pages/utils/customerSupport/whatsappAiAgent/runners/openAiTurnRunner.ts`
- `erp/src/pages/utils/maps/routeCalculation.ts`
- Testes atualizados:
  - `erp/src/services/aiGateway/__tests__/AiGateway.test.ts`
  - `erp/src/services/aiGateway/__tests__/AiQuotaManager.test.ts`
  - `erp/src/pages/App/CustomerSupport/__tests__/openAiSimulatorQuota.test.ts`
  - `erp/src/pages/utils/customerSupport/whatsappAiAgent/runners/openAiTurnRunner.test.ts`
  - `erp/src/pages/utils/inboundNfe/__tests__/inboundHybridProductScorer.test.ts`
  - `erp/src/pages/utils/__tests__/mapsDeliveryFlow.test.ts`

### 4. Solução técnica implementada
1. **Cache server-side e resolução parcial de lotes de embeddings (`openAiHandler.ts`):**
   - Cache normalizado em memória (TTL 24h, até 500 entradas, lote máx. 128 itens) com deduplicação intra-lote.
   - Em acerto total do cache, responde imediatamente antes de `checkAiQuotaOrReject` (zero chamadas à OpenAI e zero consultas de cota no Supabase); em acerto parcial, envia à OpenAI somente os textos inéditos e reconstrói a lista na ordem original.
   - Adicionado `prompt_cache_key` validado (`/^[a-z0-9_.:-]{1,128}$/i`) na lista branca da Responses API.
2. **Gateway OpenAI (`AiGateway.ts`, `openAiPayloadBuilder.ts`, `parseOpenAiResponse.ts`, `openAiCostCalculator.ts`, `aiGatewayUsageLogger.ts`):**
   - Adicionado `AiGateway.requestEmbeddingsBatch` com chunks de até 64 textos, deduplicação e cache local (RAM até 500 entradas + `localStorage` limitado a 40 entradas com TTL 24h).
   - Adicionado cache curto em memória (15–30 min, máx. 100 entradas, ignorável com `bypassDeduplication: true`) apenas para extrações determinísticas de catálogo, entrada e recibo; **`fiscal_complete_classification`, operações criativas e imagens permanecem fora deste cache**.
   - Ajustado `max_output_tokens` apenas para operações compactas sem `thinkingBudget`; chamadas com `thinkingBudget` (incluindo `fiscal_complete_classification`) mantêm `max_output_tokens: 2048` para não truncar raciocínio.
   - Envio automático de `prompt_cache_key` estável por operação/modelo e registro de `cache_hit` + desconto de `cached_tokens` na estimativa local de custo.
3. **Timeout fail-closed na reserva de cota (`AiQuotaManager.ts`):**
   - Aplicado `withTimeout(..., 10_000)` às consultas de contagem, checagem mensal e inserção de pré-alocação, bloqueando preventivamente (`AI_FAIL_CLOSED_BLOCKED`) em caso de timeout.
4. **Eliminação do loop N+1 na NF-e de entrada (`inboundEmbeddingService.ts`, `inboundHybridProductScorer.ts`):**
   - Adicionado `getOrComputeEmbeddingsBatch` e pré-carregamento em lote único de `nfDesc` + candidatos antes do laço de pontuação.
5. **Economia complementar em visão, agente WhatsApp e rotas:**
   - Redimensionamento seguro de fotos de características no cliente (máx. 1024px, JPEG 0,78, fallback transparente para o blob original).
   - `prompt_cache_key` estável no `openAiTurnRunner.ts` (separando saudação e modo com ferramentas).
   - Preferência temporária (1h) pelo proxy `/api/google-routes` em `routeCalculation.ts` após fallback bem-sucedido de `PERMISSION_DENIED` no SDK JS do navegador.

### 5. Testes executados e validações
- `cd erp; npm.cmd run build:support` — **OK** (bundles `secure-integrations.cjs` e `customer-support/*.cjs` recompilados e validados no Node nativo).
- Vitest (`AiGateway.test.ts`, `AiQuotaManager.test.ts`, `openAiSimulatorQuota.test.ts`, `inboundHybridProductScorer.test.ts`, `mapsDeliveryFlow.test.ts`, `aiProductCharacteristicsService.test.ts`, `academyContent.test.ts`, `AcademiaMorantePage.test.tsx`) — **8/8 arquivos, 93/93 testes aprovados**.
- Vitest (`openAiTurnRunner.test.ts -t "envia todas as ferramentas reais|responde a uma saudação"`) — **2/2 cenários de `prompt_cache_key` aprovados** (um cenário anterior de filtro em `catalogTools.ts` já falhava fora do escopo desta alteração e não foi tocado).
