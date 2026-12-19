# Histórico de correções fiscais de 18/12/2026

## Contribuição de vendas no painel

O gatilho de vendas do painel utiliza `dashboard_sales_contribution` para cada pedido. A consulta calculava duas vezes o instante efetivo e podia repetir os filtros de teste e o fator de receita ao projetar as cinco colunas. Isso afetava o trabalho associado às gravações do ERP e do app, inclusive em devoluções.

A [migration 20261218114742](../../supabase/migrations/20261218114742_reuse_dashboard_sales_eligibility_and_effective_time.sql) verifica a definição anterior e as permissões nas linhas 1–22. As linhas 24–47 preservam a assinatura, o fuso de cálculo usado adiante, a leitura do pedido e as condições de exclusão, teste e homologação. As linhas 48–64 reaproveitam o instante e o fator para data de São Paulo, valor de venda ou devolução, contagem e receita de mídia paga. O proprietário, o modo de execução, o caminho de pesquisa e as permissões permaneceram iguais.

Foram comparados os cinco campos de 103 pedidos distintos antes e depois da aplicação, incluindo oito devoluções e cinco registros excluídos. Não houve diferença. Em dois planos de 80 pedidos da função instalada o tempo variou de 182,957 para 40,598 ms e de 82,972 para 32,776 ms. Os acertos em blocos compartilhados ficaram próximos nas duas versões. Não houve leituras fora dos buffers nem temporários. Não foi disparado gatilho manualmente, nem houve alteração de dados, teste de interface, execução de suíte ou emissão fiscal. [Medição e limites da SCE-484](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-484--contribuição-de-vendas-no-painel) e [definição anterior](../auditorias/reversao-metricas-pedidos-2026-12-18.md#contribuição-por-pedido).

## Prévia diária de NCM

A função de borda [sync-ncms](../../supabase/functions/sync-ncms/index.ts#L196), versão 4 em produção, pede uma prévia também na execução automática. A RPC `preview_ncm_catalog_sync` comparava o lote recebido com o catálogo quatro vezes para contar inclusões, retiradas, mudanças e produtos atingidos por retiradas. As cinco últimas execuções usaram 10.516 códigos por dia, com uma mudança de vigência e nenhuma retirada no período.

A [migration 20261218115506](../../supabase/migrations/20261218115506_compare_ncm_preview_codes_once.sql) protege definição, privilégios e as chaves primárias nas linhas 1–30. As linhas 32–59 preservam o controle de acesso, a trava da prévia, o prazo e a conferência da quantidade recebida. As linhas 61–78 comparam os códigos uma única vez e guardam somente as duas chaves de cada diferença. As linhas 79–90 contam as três categorias e só procuram produtos quando existem retiradas de códigos ativos. As linhas 92–104 preservam o contrato da resposta. A rotina de aplicação, as datas de vigência, a trilha de auditoria, as confirmações por código e o horário do cron continuam inalterados.

Como o lote já havia sido consumido, foram usados os códigos reais confirmados na última execução, limitados a 11.000, e uma projeção de até 1.000 produtos. Os quatro resultados coincidiram no conjunto completo, em dois subconjuntos com uma inclusão, uma retirada e 13 produtos atingidos, e no evento histórico de mudança de vigência. Os acessos ao cache passaram de 4.383 a 1.232 no plano do conjunto completo. A maior tabela de hash passou de 1.229 para 1.234 kB. Ambos os planos dispensaram o acesso aos produtos e não usaram temporários.

O histórico, o corpo instalado e os privilégios foram conferidos no Supabase. Nenhuma sincronização foi disparada, nenhum dado foi alterado manualmente e nenhuma suíte ou tela foi executada. O efeito na próxima sincronização completa ainda não foi medido. A administração da sincronização é do ERP. O app consulta a tabela por outra RPC. [Caminhos e reversão da SCE-485](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-485--prévia-diária-de-ncm).

## Verificação de variações na Lixeira de Produtos

A consulta `get_products_trash_eligibility` repetia o acesso a `product_variations` nos controles de devoluções, vendas, movimentos de estoque, documentos fiscais, recebimentos, compras e histórico. O conjunto de produtos em análise só diminui dentro da chamada.

A [migration 20261218131406](../../supabase/migrations/20261218131406_reuse_batch_variation_ids_in_product_trash_checks.sql) valida a definição anterior, os UUIDs obrigatórios, a chave primária e os privilégios nas linhas 1–53. As linhas 55–75 guardam os IDs das variações e dos respectivos produtos na mesma ordem, somente durante a execução. As linhas 77–88 reutilizam esses pares, inclusive nas três junções de documentos e nas oito de histórico. A origem de uma mesclagem ainda pode estar fora do lote. As linhas 90–100 verificam as impressões digitais antes e depois da substituição. Nenhuma mudança na leitura de estoque, no filtro fiscal, nos documentos antigos, na prioridade dos motivos de bloqueio, nas permissões ou na operação que move um produto para a Lixeira.

Comparações de leitura no projeto operacional confirmaram 140 pares em cinco grupos de até 15 produtos, sem divergência. As etapas de dados normalizados retornaram os mesmos conjuntos de IDs para três amostras, incluindo uma com redução do conjunto de pendentes e outra com devolução e três vínculos fiscais. Nos dois planos limitados, os acertos em blocos compartilhados passaram de 828 para 656 e de 795 para 679, sem leituras fora dos buffers ou uso de temporários. O corpo e os privilégios instalados foram conferidos. Não houve execução autenticada da RPC completa, teste de exclusão, alteração de dados operacionais ou ação fiscal. [Medições, limites e reversão da SCE-487](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-487--variações-na-verificação-da-lixeira).

## Planejamento dos alertas e da conclusão automática de pedidos

A verificação do sino do ERP ainda preparava a consulta inteira do catálogo quando a lista de condições de estoque estava vazia e não havia nenhum interesse pendente. A [migration 20261218151727](../../supabase/migrations/20261218151727_plan_stock_alerts_only_when_needed.sql) valida a definição e os acessos nas linhas 1–25. As linhas 27–45 separam a verificação das condições e dos interesses na função `STABLE`, com os privilégios de quem a chamou. As linhas 46–110 mantêm a consulta que exclui produtos de teste, inclusive quando há interesses pendentes ou quando a lista nula exige a condição padrão. A decisão fica no banco. A função do sino não tem chamada correspondente no aplicativo.

A rotina de conclusão de pedidos do ERP e do aplicativo repetia expressões da data do pedido e da operação no plano de seleção. A [migration 20261218151855](../../supabase/migrations/20261218151855_reuse_schedule_dates_in_fulfillment_plan.sql) valida o corpo e as permissões nas linhas 1–22. As linhas 93–94 e 193–194 fazem o plano reutilizar cada data na mesma linha. Permanecem as guardas de homologação e de artefatos de teste, os critérios de prazo e de ordenação, a conferência da versão e a transação de estoque. A frequência de dois minutos continua igual.

As duas definições instaladas e os privilégios foram conferidos no projeto operacional. O sino devolveu a mesma lista vazia, com 223 acertos em blocos compartilhados ante 1.426 na medição anterior. No recorte dos 70 pedidos agendados, o planejamento usou 1.359 KiB ante 2.231 KiB. A seleção de leitura retornou zero candidatos no horário real e os mesmos 20 com o corte de 01/01/2099, sem diferenças de ID, versão temporal ou prazo. Não houve execução manual da conclusão, teste com gravação, emissão fiscal ou alteração de documentos. [Detalhes e reversão de SCE-489 e SCE-490](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-489--alertas-de-estoque-sem-pendências).

## Leitura de itens por compromisso

O filtro compartilhado de logística já encerrava a busca quando confirmava o vínculo necessário. Mesmo assim, a consulta do laço montava o conjunto inteiro de itens de cada compromisso antes da primeira verificação. A [migration 20261218152341](../../supabase/migrations/20261218152341_read_appointment_items_until_match.sql) confere o contrato e os privilégios nas linhas 1–24. A função mantém a origem dos itens nas linhas 39–42. As linhas 88–91 avançam pelo índice do item na ordem original e conservam os critérios das linhas 92–178. Não mudam exclusões de pedidos de teste, datas, contadores, permissões ou exibição de documentos.

A verificação de leitura comparou 215 posições sem divergências e os resultados para 123 compromissos em quatro filtros do ERP e do aplicativo. As respostas foram iguais antes e depois. Não houve teste de interface, gravação ou ação fiscal. [Amostra, limites de desempenho e reversão da SCE-491](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-491--itens-dos-compromissos).

## Campos antigos na lista de pedidos

A função de listagem fazia uma nova consulta à chave primária do mesmo pedido quando faltava um valor na coluna e precisava usar o documento antigo. No plano de 58 linhas com ao menos um dos campos ausentes, foram 23 buscas pelo cliente, 26 pelo vendedor e 55 pela data de entrega. O [ERP](../../erp/src/pages/utils/orderSyncQueries/orderListQueries.ts#L23) e o [app](../../mobile/src/features/orders/services/mobileOrderListService.ts#L302) usam essa função.

A [migration 20261218173237](../../supabase/migrations/20261218173237_reuse_visible_order_for_legacy_list_fields.sql) verifica a função, permissões e chave nas linhas 1–34. Nas linhas 36–43, as duas origens da listagem comum disponibilizam o documento visível e a data quando solicitada. As linhas 44–87 usam o mesmo pedido para os nove valores alternativos. As linhas 89–99 conferem o corpo antes e depois da instalação. O documento não entra na página materializada, na resposta ou no total. Continuam os filtros de teste, a visibilidade, os campos legados, a ordenação, o limite de 15 e a leitura separada de Lixeira e filtros de produto ou contato.

A comparação nos dois sentidos não encontrou diferença nos 58 resultados. Os planos passaram de 1.762 para 1.450 acertos, sem bloco lido fora do cache ou temporário. Em leituras de 150 pedidos por modo, as páginas, contagens e somas coincidiram. A chamada direta pelo ID de um pedido agendado também coincidiu antes e depois em ambos os modos. Nenhuma ação fiscal, escrita de teste ou execução das interfaces. [Medições e reversão da SCE-493](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-493--campos-antigos-na-lista-de-pedidos).

## Sincronização agendada de NCM sem alterações

Entre 11 e 18/12, as oito sincronizações concluídas às 03h30 de Brasília tiveram 10.516 códigos válidos cada. Sete terminaram sem diferenças. Em 15/12 houve uma mudança. O processo enviava 22 lotes por dia para `ncm_sync_staging`, calculava a prévia mesmo sem exibi-la e removia as 10.516 linhas intermediárias ao concluir. As 176 chamadas de carga geraram 30.409.360 bytes de WAL. O processo também mantém a última observação de cada código, que precisa continuar diária.

A [migration 20261218180159](../../supabase/migrations/20261218180159_confirm_unchanged_scheduled_ncm_catalog.sql) confere dependências nas linhas 1–31. As linhas 33–60 restringem a nova função à conta de serviço e à tentativa automática válida sem carga iniciada. Nas linhas 62–85, ela tenta um bloqueio que permite leituras e desiste imediatamente se houver escritor concorrente. Confere a quantidade, a vigência de cada linha e o SHA-256 dos cinco campos oficiais em ordem de código. A igualdade com toda a tabela implica a cobertura mínima de 80% dos ativos. Nas linhas 87–114, a igualdade preserva a atualização de `last_seen_at`, `last_sync_id`, `updated_at` e da execução, sem tocar na ativação interna, em `changed_at` ou no conteúdo fiscal. As linhas 116–117 limitam a execução da nova RPC. Uma divergência, virada de vigência ou bloqueio segue pelo fluxo de carga e auditoria existente.

Em [sync-ncms](../../supabase/functions/sync-ncms/index.ts#L68), as linhas 68–79 calculam o resumo com código, descrição oficial, início, fim e ato legal. As linhas 203–213 só o usam após autenticação do agendamento, download e validações da fonte. As linhas 215–231 preservam o processamento de alterações e reservam a prévia à solicitação manual. As linhas 236–237 protegem uma conclusão já confirmada pelo banco em caso de resposta perdida. O [ERP](../../erp/src/services/fiscal/ncmAdminService.ts#L157) mantém a prévia, paginação e aplicação pelo ID. Não há chamada equivalente de sincronização no app. A agenda do cron e a autenticação da função seguem iguais.

O plano de leitura percorreu os 10.516 registros pela chave, sem blocos temporários ou leituras fora do cache. Todas as datas apresentaram o formato ISO esperado. Foram conferidos o corpo instalado, o acesso restrito, a manutenção das duas RPCs manuais, a transformação do TypeScript por esbuild e a publicação ativa da versão 5 com fonte idêntica à local. Nenhuma carga, escrita de teste ou emissão fiscal foi disparada. Em 19/12 às 03h30, a rotina agendada concluiu em 1,401 s e os 10.516 códigos ficaram associados à nova execução, sem novos lotes de carga. O efeito total sobre WAL ainda depende de medição. [Medição e reversão na SCE-527](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-527--sincronização-agendada-de-ncm).

## Datas na conclusão dos pedidos agendados

O seletor da rotina de dois em dois minutos montava duas projeções independentes. A primeira extraía uma data geral também nas vendas. Nesse tipo, somente o prazo das operações entra na decisão final. Das 25 linhas que passaram pelas primeiras verificações no recorte, 24 eram vendas.

A [migration 20261218180709](../../supabase/migrations/20261218180709_share_fulfillment_schedule_input_per_order.sql) preserva a assinatura, a configuração de segurança e a definição esperada nas linhas 1–25. As linhas 27–73 calculam a data geral para assistência e devolução e as operações para venda. As linhas 74–94 removem a segunda projeção e ajustam referências. As linhas 96–101 conferem a instalação. O cálculo por operação mantém a ordem original das datas alternativas, inclusive na operação implícita. As verificações de testes e homologação, o tratamento de conflitos, o estoque e toda a escrita posterior à seleção permanecem iguais.

Na leitura limitada a 100 linhas, os 22 prazos da seleção automática e os 24 do recorte de vendas com a condição de identidade coincidiram nos dois sentidos. A comparação incluiu prazos futuros. A memória de planejamento do seletor completo passou de 1.429 para 1.217 KiB. O trecho que processa pedidos continuou textualmente igual. A rotina não foi invocada como teste. [Medição e reversão na SCE-528](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-528--datas-na-conclusão-automática).

## Memória na consulta das rotas

A função de Agenda e Logística armazenava o documento de cada pedido de rota para conferir o filtro final e contar compromissos por data. A pré-seleção de 22 pedidos em um recorte de 160 linhas, usando início em 18/12 e filtro de hoje, somou 214.214 bytes nas linhas intermediárias. A rota do [app](../../mobile/src/features/logistics/hooks/useDeliveryRoute.ts#L15) usa esses parâmetros. O [acesso compartilhado](../../shared-utils/orders/orderScheduleServerQuery.ts#L12) também atende [Cronograma do ERP](../../erp/src/pages/utils/orderSyncQueries/scheduledOrdersQuery.ts#L13), [montagem no ERP](../../erp/src/pages/App/Logistics/services/assemblyOrderListService.ts#L6) e [logística no app](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.ts#L62).

A [migration 20261218181101](../../supabase/migrations/20261218181101_retain_only_dates_for_delivery_route_counts.sql) verifica a função e o acesso nas linhas 1–27. As linhas 28–62 guardam o resultado do filtro e uma data por compromisso elegível no primeiro conjunto de rotas. As montagens mantêm o documento para avaliar os itens. As linhas 63–96 montam o documento uma vez depois das exclusões iniciais. As linhas 97–125 leem as datas para os contadores, inclusive quando uma data fica fora da seleção final. As linhas 126–139 verificam a substituição. Permanecem os filtros de teste e exclusão, as permissões, o cálculo de datas antigas, a ordem dos IDs e a entrega de todos os resultados nas telas sem paginação.

As mesmas 22 linhas passaram a somar 2.417 bytes. As respostas coincidiram nos seis escopos, em recortes de 45 pedidos. Na leitura direta da RPC anterior e instalada, o conteúdo integral coincidiu na janela de 18 a 19/12 com o filtro de hoje, nove IDs e contadores de 9, 6 e 0. Não houve teste de interface ou ação fiscal. [Medição e reversão na SCE-529](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-529--memória-na-consulta-das-rotas).

## Modularização estrutural dos 20 maiores arquivos `.ts`/`.tsx` acima de 500 linhas

### Problema identificado e sintomas observados
A varredura dos **7.017** arquivos `.ts` e `.tsx` rastreados (excluindo `scratch/`, ignorado pelo `.gitignore`) confirmou **0** arquivos de produção acima de 1.000 linhas e **5** arquivos de teste acima de 1.000 linhas. Seguindo o critério aprovado pelo operador e o limite prioritário de 500 linhas da seção 22 do `AGENTS.md`, foram selecionados os **20 maiores arquivos rastreados acima de 500 linhas** (todos os 3 arquivos fiscais de produção acima de 500 linhas + os 17 maiores arquivos de teste).

### Causa raiz técnica comprovada
Acúmulo incremental de múltiplas responsabilidades no mesmo módulo:
- Nos 3 arquivos fiscais de produção (`transmit-operation-draft.ts` com 786 linhas, `emit.ts` com 661 e `sefaz-inbound-sync/index.ts` com 543): carregamento de linhas/configurações, preparação/assinatura/validação XSD de tentativas, reserva/reativação de documentos, despacho SOAP mTLS, reconciliação e controle de intervalo NSU coexistiam no entrypoint HTTP.
- Nas 17 suítes de teste (683 a 2.309 linhas): fixtures, helpers de banco/estado e dezenas de casos de domínios distintos concentravam-se em um único arquivo.

### Arquivos modificados e criados (recorte fiscal e lista completa dos 20 alvos)
1. **Produção fiscal (`api/nfe/` e `supabase/functions/`):**
   - `api/nfe/transmit-operation-draft.ts` (786 → 314 linhas) + `api/nfe/operation-draft/draftLinesLoader.ts` (227), `draftAttemptPreparation.ts` (379) e `draftSefazDispatch.ts` (153).
   - `api/nfe/emit.ts` (661 → 315 linhas) + `api/nfe/emit/emitRetryFlow.ts` (286), `emitNewEmissionPreparation.ts` (227) e `emitSefazDispatch.ts` (139).
   - `supabase/functions/sefaz-inbound-sync/index.ts` (543 → 247 linhas) + `supabase/functions/sefaz-inbound-sync/utils/syncIntervalReservation.ts` (184) e `distDfeCycle.ts` (286).
2. **Suítes fiscais e de pedidos do ERP:**
   - `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/useNfeEmission.test.tsx` (2.309 → 315 linhas) + subpasta `nfe-emission-cases/` (`draftQueueAndPurposeCases.tsx`, `preparationAndPreviewCases.tsx`, `consultationAndRetryCases.tsx`, `numberingAndRetry217Cases.tsx`, `reconciliationAndNoticesCases.tsx`, `itemSnapshotsAndInterstateCases.tsx`, `recipientValidationCases.tsx`, `fieldErrorsAndPostOrderCases.tsx`).
   - `erp/src/pages/utils/nfe/__tests__/transmitOperationDraft.test.ts` (1.403 → 109 linhas) + subpasta `transmit-operation-draft-cases/` (`draftTestFixtures.ts`, `draftValidationAndRejectionCases.ts`, `draftConcurrencyAndReconciliationCases.ts`, `draftIdentityAndPreviewCases.ts`).
   - `erp/src/pages/utils/nfe/__tests__/hmlTechnicalEmission.test.ts` (1.137 → 63 linhas) + subpasta `hml-technical-emission-cases/` (`hmlEmissionFixtures.ts`, `hmlValidationAndRejectionCases.ts`, `hmlAuthorizationAndRetryCases.ts`, `hmlLocksAndInterstateCases.ts`).
   - `erp/src/pages/App/SalesOrder/hooks/__tests__/useSalesOrderForm.test.tsx` (876 → 61 linhas) + subpasta `sales-order-form-cases/` (`draftLifecycleCases.tsx`, `autosaveAndRecoveryCases.tsx`, `customerAddressToggleCases.tsx`).
   - `erp/src/pages/utils/nfe/__tests__/hmlNormalSaleRuleSet.test.ts` (804 → 120 linhas) + subpasta `hml-normal-sale-cases/` (`serviceVoutroAndBillingCases.ts`, `emissionModelAndCnpjCases.ts`, `totalsAndPisCofinsCases.ts`).
   - `erp/src/pages/utils/orderMutation/__tests__/orderCreationAtomicity.test.ts` (790 → 187 linhas) + subpasta `order-atomicity-cases/` (`retriesAndSnapshotsCases.ts`, `statusAndCancellationSnapshotCases.ts`, `itemsSchedulingAndIdempotencyCases.ts`).
   - `erp/src/pages/utils/nfe/__tests__/interstateOutboundFiscalMatrix.test.ts` (732 → 42 linhas) + subpasta `interstate-matrix-cases/` (`interstateMatrixFixtures.ts`, `matrixCoreEvaluationCases.ts`, `matrixRoutingAndApprovalCases.ts`).
3. **Suítes Mobile e demais ERP/Playwright:**
   - `mobile/src/features/products/services/__tests__/mobileProductMutationService.test.ts` (1.526 → 241 linhas) + `mutation-service-cases/`.
   - `erp/tests/support-readonly/support-login.spec.ts` (1.010 → 460 linhas) + `supportReadonlyLogin.ts`, `supportReadonlyMetaChecks.ts`, `supportReadonlyConversationChecks.ts` e `supportReadonlyAudioAndLayoutChecks.ts`.
   - `mobile/src/services/offline/__tests__/offlineSyncAndModules.test.ts` (992 → 394 linhas) + `offline-sync-cases/`.
   - `erp/src/pages/utils/__tests__/complementaryFinancialAssistant.test.ts` (922 → 79 linhas) + `complementary-assistant-cases/`.
   - `mobile/src/features/products/domain/__tests__/productCharacteristics.test.ts` (853 → 8 linhas) + `product-characteristics-cases/`.
   - `erp/src/pages/App/CustomerSupport/__tests__/whatsappAiAgentService.test.ts` (757 → 280 linhas) + `whatsapp-ai-agent-cases/`.
   - `mobile/e2e/delivery-flow.spec.ts` (750 → 12 linhas) + `delivery-flow-cases/`.
   - `erp/src/pages/utils/__tests__/latestRulesBattery.test.ts` (742 → 75 linhas) + `latest-rules-cases/`.
   - `mobile/src/features/products/services/__tests__/mobileProductFetchService.test.ts` (696 → 25 linhas) + `fetch-service-cases/`.
   - `erp/src/services/aiAgent/__tests__/agentExtendedToolsAndPermissions.test.ts` (683 → 8 linhas) + `extended-tools-cases/`.

### Solução técnica implementada
Extração estritamente estrutural (SRP, coesão e baixo acoplamento), seguindo `safe-refactor` e o padrão já adotado no repositório (`register*Cases`). Total: **85 arquivos `.ts`/`.tsx` tocados/criados, todos `<= 491` linhas (`OVER_500=0`, `ANY_OVER_1000=0`)**. Foram integralmente preservados contratos HTTP, códigos de status, mensagens de erro, ordem de validações, integridade de snapshots/hashes, locks otimistas (`updated_at`), validação XSD oficial antes de envio, separação `tpAmb=1/2`, ausência de transações abertas durante I/O SOAP/mTLS, extensões `.ts` nos imports Deno da Edge Function, contagem Vercel `11/12` e proibição de CC-e. Bundles `erp/server/nfe/*.cjs` regenerados via `build:fiscal`; Edge Function não foi publicada.

### Testes e validações executados
- `npm run build:fiscal --prefix erp`: **aprovado** (`18` rotas empacotadas, `11/12` funções Vercel, carregamento nativo Node + WASM/XSD).
- `esbuild` na Edge Function `supabase/functions/sefaz-inbound-sync/index.ts` (imports HTTP externos): **`EDGE_ESBUILD_OK`**.
- `tsc --noEmit -p erp/tsconfig.fiscal.json`: **0 erros** nos arquivos fiscais modificados/criados (`api/nfe/transmit-operation-draft.ts`, `api/nfe/operation-draft/*`, `api/nfe/emit.ts`, `api/nfe/emit/*`); os demais erros reportados são pré-existentes em arquivos fora do lote.
- **Vitest ERP (pós-edição):**
  - `transmitOperationDraft.test.ts` (`87/87`), `fiscalEmissionApi.test.ts` (`9/9`), `inboundSefazAutoXmlFix.test.ts` (`7/7`).
  - `useNfeEmission.test.tsx` (`109/109`), `hmlTechnicalEmission.test.ts` (`45/45`), `useSalesOrderForm.test.tsx` (`50/50`), `hmlNormalSaleRuleSet.test.ts` (`52/52`), `orderCreationAtomicity.test.ts` (`37/37`), `interstateOutboundFiscalMatrix.test.ts` (`55/55`).
  - `agentExtendedToolsAndPermissions.test.ts` (`11/11`).
  - `whatsappAiAgentService.test.ts` (`18/20`, mesmas 2 falhas pré-existentes do baseline).
  - `complementaryFinancialAssistant.test.ts` e `latestRulesBattery.test.ts` mantiveram o erro pré-existente `EISDIR: illegal operation on a directory, read ../../` do baseline (arquivos auxiliares validados por `esbuild`: `ALL_C_SYNTAX_OK`).
- **Vitest Mobile (pós-edição):** `mobileProductMutationService.test.ts` (`41/41`), `mobileProductFetchService.test.ts` (`27/27`), `productCharacteristics.test.ts` (`43/45`, mesmas 2 falhas pré-existentes) e `offlineSyncAndModules.test.ts` (`11/15`, mesmas 4 falhas pré-existentes).
- **Playwright `--list` (sem abrir navegador):** `mobile/e2e/delivery-flow.spec.ts` (`8` testes listados em 2 projetos) e `erp/tests/support-readonly/support-login.spec.ts` (`1` teste listado + `SUPPORT_SPEC_ESBUILD_OK`).

## Modularização estrutural — Lote 2: todos os 9 testes restantes `>500` linhas + 11 maiores arquivos de produção

### Problema identificado e sintomas observados
Após o primeiro lote, restavam **9** arquivos `.ts`/`.tsx` acima de 500 linhas em todo o repositório (todos de teste; **0** arquivos de produção acima de 500 linhas). Conforme o escopo aprovado pelo operador, foram selecionados os **9 testes `>500` linhas** e os **11 maiores módulos ativos de produção** (464–488 linhas na contagem com nova linha final, excluindo `scripts/archive/` e `scratch/`), zerando ocorrências acima de 500 linhas em **7.114** arquivos `.ts`/`.tsx` (rastreados e novos no working tree, excluindo `.d.ts` e `scratch/`).

### Causa raiz técnica comprovada
- Nos 6 módulos fiscais de produção (`normalSalePreparation.ts`, `emitHmlTechnical.ts`, `normalSaleRuleSet.ts`, `fiscalXmlAudit.ts`, `order-cancellation-policy.ts`, `NfeEmissionModal.tsx`), decisões de elegibilidade, classificação de falhas RPC, preparação/leitura de snapshot XML, comparação de itens e coleta de evidências ainda coexistiam com os fluxos principais.
- Nos 5 módulos de produção ERP/Mobile/MCP (`MobileProductCard.tsx`, `ReportView.tsx`, `src/mcp/server.ts`, `useProductTechnicalTab.ts`, `LabelGridModelModal.tsx`), renderizações de cabeçalho/configurações, efeitos de sincronização de filtros, especificações OpenAPI/rotas HTTP e handlers de escopo concentravam múltiplas responsabilidades.
- Nas 9 suítes de teste (516–583 linhas), casos de domínios distintos permaneciam no mesmo arquivo principal.

### Arquivos modificados e criados (20 alvos → 56 arquivos `.ts`/`.tsx`, todos `<= 443` linhas)
1. **Produção fiscal (`api/nfe/` e ERP):**
   - `api/nfe/normal-sale/normalSalePreparation.ts` (`488 → 303`) + `api/nfe/normal-sale/preparationRpcFailure.ts` (`197`).
   - `api/nfe/emitHmlTechnical.ts` (`481 → 275`) + `api/nfe/hml-technical/snapshotPreparation.ts` (`172`) e `persistedSnapshotXml.ts` (`186`).
   - `api/nfe/normalSaleRuleSet.ts` (`479 → 258`) + `api/nfe/normal-sale/determineNormalSaleDocument.ts` (`287`).
   - `api/nfe/fiscalXmlAudit.ts` (`469 → 258`) + `api/nfe/fiscalXmlAuditItemComparison.ts` (`227`).
   - `api/nfe/order-cancellation-policy.ts` (`466 → 257`) + `api/nfe/cancellation-policy/documentEligibility.ts` (`170`) e `batchDocumentPolicy.ts` (`98`).
   - `erp/src/pages/App/SalesOrder/OrderActions/NfeEmissionModal.tsx` (`468 → 426`) + `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/utils/nfeModalIssueEvidence.ts` (`90`).
2. **Demais módulos de produção (ERP, Mobile e MCP):**
   - `mobile/src/features/products/components/MobileProductCard.tsx` (`467 → 337`) + `MobileProductCardHeader.tsx` (`216`).
   - `erp/src/pages/App/SalesOrder/Reports/components/ReportView.tsx` (`464 → 361`) + `useReportViewSync.ts` (`443`) e `useReportViewFilterEffects.ts` (`186`).
   - `src/mcp/server.ts` (`465 → 260`) + `src/mcp/openApiSpec.ts` (`49`) e `src/mcp/httpRoutes.ts` (`189`).
   - `erp/src/pages/App/Products/components/tabs/technical/hooks/useProductTechnicalTab.ts` (`464 → 190`) + `useCharacteristicScopeHandlers.ts` (`351`).
   - `erp/src/pages/App/Stock/LabelPrinting/modals/LabelGridModelModal.tsx` (`464 → 355`) + `label-grid-model-editor/LabelGridModelSettingsView.tsx` (`135`).
3. **9 suítes de teste `>500` linhas (todos os arquivos resultantes `<= 372` linhas):**
   - `erp/src/pages/utils/nfe/__tests__/nfeServiceServerBoundary.test.ts` (`584 → 33`) + `nfe-service-server-boundary-cases/{boundaryErrorAndRetryCases.ts (196), boundaryPayloadAndIntentCases.ts (372)}`.
   - `erp/src/pages/App/SalesOrder/ShippingComponents/OrderAppointments.test.tsx` (`582 → 156`) + `order-appointments-cases/{orderAppointmentsTestContext.ts (26), orderAppointmentsNoticesAndModalCases.tsx (172), orderAppointmentsScheduleAndAddressCases.tsx (151), orderAppointmentsAllocationCases.tsx (174)}`.
   - `erp/src/pages/App/FiscalDocuments/__tests__/issuedFiscalDocumentDetailsModal.test.tsx` (`564 → 129`) + `issued-fiscal-details-cases/{issuedFiscalDetailsXmlAndDraftCases.tsx (159), issuedFiscalDetailsActionsAndNoticeCases.tsx (306)}`.
   - `mobile/src/features/products/services/__tests__/mobileProductTechnicalService.test.ts` (`552 → 31`) + `mobile-technical-service-cases/{technicalLinksAndDependenciesCases.ts (300), technicalWeightMeasureAndOptionsCases.ts (245)}`.
   - `erp/tests/e2e/products/categories-deletion-safety.spec.ts` (`534 → 89`) + `category-deletion-safety-cases/{categoryCrudAndLinksCases.ts (149), categoryDeletionAndFilterCases.ts (159), categoryAttributesAndHealthCases.ts (163)}`.
   - `erp/tests/e2e/orders/order-normalization.spec.ts` (`530 → 56`) + `order-normalization-cases/{orderUiFlowCases.ts (309), orderLifecycleAndAtomicityCases.ts (188)}`.
   - `erp/src/pages/App/Products/ProductList/hooks/actions/catalogPublicationValidation.test.ts` (`525 → 17`) + `catalog-publication-cases/{catalogBasicAndCategoryRulesCases.ts (246), catalogOptionalGroupsAndVariationsCases.ts (276)}`.
   - `erp/src/pages/utils/productService/productFilterBuilder.test.ts` (`520 → 18`) + `product-filter-builder-cases/{filterCancellationAndBaseCases.ts (162), filterPaginationAndTrashCases.ts (167), filterVariationSearchAndExclusionCases.ts (194)}`.
   - `erp/src/pages/utils/__tests__/whatsappMetaApiSend.test.ts` (`517 → 82`) + `whatsapp-meta-api-cases/{metaSendValidationAndFallbackCases.ts (167), metaTemplateParamsAndProtectionCases.ts (287)}`.

### Solução técnica implementada
Extração estritamente estrutural (`safe-refactor` + padrão `register*Cases`), mantendo contratos, exports públicos (`evaluateDocumentEligibility`, `evaluateOperationDocumentEligibility`), validações RHF + `zodResolver`, extensões `.js` no MCP ESM, contagem Vercel `11/12`, invariantes fiscais (`tpAmb=1/2`, snapshots/hashes, XSD, ausência de transações abertas durante I/O SOAP) e proibição de CC-e. Durante a checagem de tipos, `useReportViewSync.ts` foi ainda desmembrado em `useReportViewFilterEffects.ts` (`515 → 443`) e teve a tipagem do callback `updateReport` alinhada (`source: 'erp' | 'csv'`, `reportData?: any`), eliminando `TS2322` em `ReportView.tsx(98,5)`. A refatoração de `LabelGridModelModal.tsx` é puramente interna e não altera a operação do estoquista (`guia-pratico-estoque.pdf` mantido inalterado).

### Testes e validações executados
- **Varredura de linhas (`git ls-files` + não rastreados, excluindo `.d.ts` e `scratch/`):** `TOTAL_SCANNED=7114`, **`OVER_1000=0`**, **`OVER_500=0`**.
- **Fiscal:** `npm.cmd run build:fiscal --prefix erp` aprovado (`18` rotas empacotadas, `11/12` funções Vercel, WASM/XSD); `tsc --noEmit -p erp/tsconfig.fiscal.json` com **0 erros** em todos os arquivos fiscais do Lote 2; 7 suítes Vitest fiscais aprovadas (`302/302`).
- **Step 2 (ERP, Mobile e MCP):**
  - `npm.cmd run mcp:test` aprovado (`exit 0`, nenhum arquivo de teste em `src/mcp/`) + bundle `esbuild` (`MCP_ESBUILD_OK`).
  - `ReportView.tsx`, `useReportViewSync.ts` e `useReportViewFilterEffects.ts`: `esbuild` (`REPORT_ESBUILD_OK`) e `tsc --noEmit -p erp/tsconfig.json` com **0 erros** após ajuste de tipo.
  - `LabelGridModel`: `29/29` aprovados (`labelGridModelFactory.test.ts` 2, `labelGridModelPersistence.test.ts` 12, `LabelGridModelBoundary.test.tsx` 4, `labelGridModelPage.test.tsx` 11) e `0` erros em `tsc`.
  - `MobileProductCard`: `MobileProductCard.exitBadge.test.tsx` (`2/2`) e `0` erros em `mobile/tsconfig.json`.
  - `useProductTechnicalTab`: equivalência estrutural do corpo de `useCharacteristicScopeHandlers.ts` confirmada contra `HEAD` (única adição: `setCharacteristicSearchTerm` nas dependências do `useCallback`) e `TS2345` na linha 71 já existente no arquivo original; as 4 suítes `ProductTechnicalTab*`/`useProductTechnicalTab*` registraram `20/30` (10 falhas não comparadas com baseline `HEAD`: 3 em `useProductTechnicalTab.test.ts`, 1 em `useProductTechnicalTabGroups.test.ts`, 4 em `ProductTechnicalTab.test.tsx` e 2 em `ProductTechnicalTabFieldApplicability.test.tsx`).
- **Step 3 (9 suítes de teste):**
  - **Vitest ERP (pós-split):** `productFilterBuilder.test.ts` (`22/22`), `whatsappMetaApiSend.test.ts` (`17/17`), `nfeServiceServerBoundary.test.ts` (`32/33`, 1 falha pré-existente), `catalogPublicationValidation.test.ts` (`12/14`, 2 falhas pré-existentes), `OrderAppointments.test.tsx` (`2/19`, 17 falhas pré-existentes), `issuedFiscalDocumentDetailsModal.test.tsx` (`14/15`, 1 falha pré-existente) — total **`99 passed | 21 failed (120)`**, idêntico ao baseline pré-edição (`99 passed | 21 failed (120)`).
  - **Vitest Mobile (pós-split):** `mobileProductTechnicalService.test.ts` (`15/15`, idêntico ao baseline `15/15`).
  - **Playwright `--list` (sem abrir navegador):** `categories-deletion-safety.spec.ts` e `order-normalization.spec.ts` com **30 testes em 7 arquivos** (mesmos 30 cenários do baseline) + `E2E_ESBUILD_OK`.

## Modularização estrutural — Lote 3: 20 maiores arquivos ativos de produção (449–462 linhas)

### Problema identificado e sintomas observados
Na re-varredura dos **7.114** arquivos `.ts`/`.tsx` (rastreados e não rastreados, excluindo `.d.ts` e `scratch/` ignorada), restaram **0** arquivos acima de 500 linhas (`OVER_500=0`). Conforme critério aprovado pelo operador, foram selecionados os **20 maiores módulos ativos de produção** (449–462 linhas sem newline final / 450–463 com newline final, excluindo testes, specs, `scripts/archive/` e `scratch/`).

### Causa raiz técnica comprovada
- Nos **4 arquivos fiscais de produção** (`api/nfe/export-documents.ts`, `erp/src/pages/App/FiscalDocuments/index.tsx`, `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/NfeTransportSection.tsx` e `api/nfe/cancellationPreflight.ts`), validação/paginação de exportação, banner/orquestração de modais, seleção de responsável/frete terceirizado e auditoria de cancelamento por edição de pedido coexistiam no mesmo módulo.
- Nos **16 demais módulos ativos** (ERP, `shared-utils` e Mobile), estado/política de categorias, popover de insights, depuração/anexos de modelo, persistência de previews, menu/badges de pessoa, célula de descrição de itens, matriz de paridade, seleção de período, lógica de colunas/badges da tabela de pedidos (com duplicação entre linha desktop e card mobile), constantes Meta, `StyleSheet`, prompt/delta de IA, carregamento de opções de manuseio, busca técnica, handlers de preço e carregamento de colaboradores estavam acoplados aos componentes/serviços principais.

### Arquivos modificados e criados (20 alvos → 50 arquivos `.ts`/`.tsx`, todos `<= 396` linhas)
1. **Produção fiscal (`api/nfe/` e ERP — 12 arquivos):**
   - `api/nfe/export-documents.ts` (`462 → 115`) + `api/nfe/export-documents/exportQueriesAndSummary.ts` (`293`) e `loadExportPage.ts` (`246`).
   - `erp/src/pages/App/FiscalDocuments/index.tsx` (`462 → 344`) + `components/FiscalDocumentsFeedbackBanner.tsx` (`65`) e `FiscalDocumentsModalsHost.tsx` (`147`).
   - `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/NfeTransportSection.tsx` (`458 → 247`) + `transport/getTransportModalInfo.ts` (`60`), `TransportResponsibleSelector.tsx` (`130`) e `ThirdPartyFreightSection.tsx` (`86`).
   - `api/nfe/cancellationPreflight.ts` (`451 → 324`) + `api/nfe/cancellation-preflight/validateOrderEditCancellation.ts` (`158`).
2. **ERP não fiscal (9 alvos → 23 arquivos):**
   - `erp/src/pages/App/Products/Categories/hooks/useCategoriesAndEnvironments.ts` (`463 → 345`) + `categoryCharacteristicPolicy.ts` (`102`) e `useCategoriesCatalogData.ts` (`121`).
   - `erp/src/pages/App/SalesOrder/Reports/components/ReportMatrixAnalysis.tsx` (`461 → 286`) + `ReportQuadrantInsightsPopover.tsx` (`172`).
   - `erp/src/pages/App/Marketing/Posts/components/ModelFormModal.tsx` (`459 → 378`) + `model-form/buildModelDebugData.ts` (`80`) e `ModelFormAssetsField.tsx` (`64`).
   - `erp/src/pages/App/Marketing/Posts/services/persistence/postCreatorService.ts` (`456 → 292`) + `postCreatorPreviewStore.ts` (`177`).
   - `erp/src/pages/App/Registrations/shared/components/PersonRow.tsx` (`459 → 254`) + `personRoleBadge.tsx` (`51`) e `PersonRowActionsMenu.tsx` (`217`).
   - `erp/src/pages/App/SalesOrder/ItemsTable/BodyRowDesktop.tsx` (`458 → 304`) + `BodyRowDesktopDescriptionCell.tsx` (`237`).
   - `erp/src/types/orderParityMapping.ts` (`458 → 189`) + `orderParityItemsMapping.ts` (`123`) e `orderParityPaymentsAndStatusMapping.ts` (`159`).
   - `erp/src/pages/App/SalesOrder/ShippingComponents/agendamento/ScheduledDateCardsSection.tsx` (`457 → 363`) + `ScheduledDateRangeCard.tsx` (`138`).
   - `erp/src/pages/App/SalesOrder/OrderHistoryList/components/OrderHistoryTable.tsx` (`450 → 248`) + `extractOrderFiscalBadgeProps.ts` (`34`) e `useOrderTableColumns.ts` (`148`).
3. **Shared e Mobile (7 alvos → 15 arquivos):**
   - `shared-utils/meta/metaCatalogPayload.ts` (`459 → 340`) + `metaCatalogConstants.ts` (`135`).
   - `mobile/src/features/finance/components/modals/CategorySelectModal.tsx` (`463 → 244`) + `categorySelectModal.styles.ts` (`221`).
   - `mobile/src/services/financialAiAssistantService.ts` (`461 → 316`) + `financial/extraction/financialIntentPrompt.ts` (`85`) e `localSemanticDelta.ts` (`85`).
   - `mobile/src/features/assemblies/screens/NativeAssembliesScreen.tsx` (`457 → 351`) + `hooks/useAssemblyHandlingOptions.ts` (`137`).
   - `mobile/src/features/products/modals/tabs/technical/ProductFormTechnicalTab.tsx` (`457 → 396`) + `useProductTechnicalTabSearch.ts` (`128`).
   - `mobile/src/features/products/modals/tabs/prices/ProductFormPricesTab.tsx` (`455 → 337`) + `useProductPricesHandlers.ts` (`158`).
   - `mobile/src/features/finance/hooks/useTransactionForm.ts` (`454 → 390`) + `useTransactionCollaborators.ts` (`81`).

### Solução técnica implementada
Extração estritamente estrutural (`safe-refactor`), preservando contratos/exports públicos (`ThirdPartyTransporterForm`, `ORDER_PARITY_FIELD_MATRIX`, `META_CATALOG_*`, `LocalSemanticDelta`, `postCreatorService`), schemas RHF + `zodResolver`, paginação fixa, contagem Vercel (`11/12` — nenhum arquivo não-`_` adicionado em `erp/api/`), invariantes fiscais (`tpAmb=1/2`, snapshots/hashes, XSD, ausência de transações abertas durante I/O SOAP) e proibição de CC-e. Em `getTransportModalInfo.ts`, o parâmetro `freightContractResponsible` passou a aceitar `undefined` para corresponder ao retorno de `resolveTransport`. Em `OrderHistoryTable.tsx`, a extração de `extractOrderFiscalBadgeProps.ts` eliminou a duplicação entre tabela desktop e card mobile.

### Testes e validações executados
- **Varredura de linhas:** `TOTAL_SCANNED=7144`, **`OVER_500=0`**, **50** arquivos do Lote 3 todos `<= 396` linhas.
- **Fiscal:** `npm.cmd run build:fiscal --prefix erp` aprovado (`18` rotas empacotadas, `11/12` funções Vercel, WASM/XSD); `tsc --noEmit -p erp/tsconfig.fiscal.json` com **0 erros** em todos os arquivos fiscais do Lote 3 após ajuste de `freightContractResponsible?`; 6 suítes Vitest fiscais aprovadas (`78` passed: `fiscalCancellationPolicy.test.ts` `12/12`, `orderCancellationPolicyEndpoint.test.ts` `28/28`, `fiscalEmissionApi.test.ts` `9/9`, `fiscalPendencyPageActions.test.tsx`, `fiscalDocumentsComponents.test.tsx`, `fiscalDocumentRowActions.test.tsx`); `NfeTransportSection.test.tsx` teve `3` falhas pré-existentes (expectativas anteriores ao controle `Informar entrega?` já existente no `HEAD`).
- **Vitest ERP/Mobile:** `metaCatalogPayload.test.ts` (`9/9`), `financialAiAssistantRules.test.ts` (`7/7`), `OrderHistoryTable.test.tsx` (`6/6`). `useCategoriesAndEnvironments.test.tsx` registrou `5/8` (`3` falhas pré-existentes de `linksUnchanged`/`superRefine` já presentes no `HEAD`); `ProductFormPricesTab.header.test.tsx` manteve `0/2` (`StyleSheet.flatten is not a function` em `FormTextInput.tsx`).
- **TypeScript Mobile (`mobile/tsconfig.json` filtrado):** **0 erros** nos 13 arquivos refatorados/criados exceto os erros pré-existentes em linhas não alteradas (`ProductFormPricesTab.tsx:325-330` e `financialAiAssistantService.ts:261`).
- **TypeScript ERP (`erp/tsconfig.json` filtrado):** **0 erros** nos arquivos de produção criados/modificados do Lote 3 após os ajustes de tipo em `metaCatalogPayload.ts`, `buildModelDebugData.ts`, `categoryCharacteristicPolicy.ts`, `PersonRowActionsMenu.tsx` e `BodyRowDesktopDescriptionCell.tsx`. Os erros reportados em `FiscalDocuments/__tests__/*` são pré-existentes em testes fora do escopo de produção do Lote 3.

## Busca de NCMs ativos (`public.search_ncms` — SCE-499)

- **Problema:** a RPC `public.search_ncms` (usada por `erp/src/services/fiscal/ncmService.ts`, `mobile/src/features/products/services/products/mobileProductFiscalService.ts`, `api/products/classificationCatalogLookup.ts` e `api/products/classify.ts`) acumulava `51` chamadas, `17,1 s`, `335,03 ms` médios e `44.727` `shared_blks_hit` (~877/chamada).
- **Causa raiz:** `Seq Scan` nas `10.516` linhas de `public.ncms` (`4,9 MB`, apenas `21` ativas), `2` `SubPlan`s correlacionados por linha (`unnest(string_to_array(...))` + `immutable_unaccent`) e estatística desatualizada em `public.ncm_aliases` (`n_live_tup = 0`).
- **Arquivos/objetos alterados:** [20261219000116_optimize_phone_match_ncm_search_and_employee_email.sql](../../supabase/migrations/20261219000116_optimize_phone_match_ncm_search_and_employee_email.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução:** criação do índice parcial `idx_ncms_active_code` (`16 kB`, `active = true AND is_active = true`), `ANALYZE public.ncm_aliases` (`306` ativos) e reescrita de `public.search_ncms` separando o ramo numérico e pré-computando `v_patterns` uma única vez, mantendo `LEFT JOIN public.ncm_aliases`, `SECURITY DEFINER`, `SET search_path TO 'public', 'pg_temp'` e ACL (`anon = false`, `authenticated = true`, `service_role = true`).
- **Validação:** `EXPLAIN (ANALYZE, BUFFERS, COSTS)` passou de `cost=837.35..837.36` / ~`877` hits / `335,03 ms` médios históricos para `Index Scan using idx_ncms_active_code`, `cost=17.99..18.00`, `37` `shared_blks_hit` e `7,158 ms`. Zero regressões nos advisors (`health = 0`, demais contagens idênticas). Sem emissão fiscal ou alteração de regras tributárias. [Detalhes e reversão na SCE-499](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-499--busca-de-ncms-ativos-publicsearch_ncms).

## Remoção de consulta redundante a `public.ncms` após `search_ncms` e projeções fiscais em `settings` (SCE-502 / SCE-503)

- **Problema:** `erp/src/services/fiscal/ncmService.ts` e `mobile/src/features/products/services/products/mobileProductFiscalService.ts` executavam `.from('ncms').select('code').in('code', codes).eq('active', true).eq('is_active', true)` após `search_ncms`, que já aplica ambos os filtros e vigência. Além disso, `mobileProductFiscalService.ts` (`fiscalDefaults`, `216` B) e `mobile/src/services/stock/invoices/inboundInvoiceImportService.ts` (`companyCnpj`, `26` B) baixavam toda a linha `app` de `public.settings` (`74.740` B).
- **Arquivos modificados:** `erp/src/services/fiscal/ncmService.ts`, `erp/src/services/fiscal/ncmService.test.ts`, `mobile/src/features/products/services/products/mobileProductFiscalService.ts`, `mobile/src/features/products/services/__tests__/mobileProductFiscalService.test.ts` e `mobile/src/services/stock/invoices/inboundInvoiceImportService.ts`.
- **Solução e preservação:** removida a segunda ida a `public.ncms` nas duas plataformas (mantendo `max_results: Math.max(maxResults * 10, 100)` no ERP por conta da ordenação por `code` na RPC antes do sort por `rank` no cliente, além de `ncm_aliases`), e estreitadas as projeções JSONB de `public.settings` para `fiscalDefaults` (`-99,7%`) e `companyCnpj` (`-99,97%`). Sem impacto operacional no guia de estoque (`guia-pratico-estoque.pdf` mantido).
- **Validação:** ERP Vitest `ncmService.test.ts` (`1/1`), `ProductNcmSelector.test.tsx` (`9/9`), `NcmSelect.test.tsx` (`8/8`); Mobile Vitest `mobileProductFiscalService.test.ts` (`1/1`); `git diff --check` limpo. Sem emissão fiscal ou OTA. [Detalhes na SCE-502/SCE-503](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-502--projeções-jsonb-estreitas-em-publicsettings-id--app).

## Triggers de escrita em `public.orders` (SCE-504 e SCE-505)

- **Problema:** em todo `UPDATE` de `public.orders`, `refresh_dashboard_metrics_trigger()` serializava `to_jsonb(OLD/NEW)` e reexecutava `refresh_dashboard_metric_day(v_old_day)` mesmo em edições sem impacto nas métricas diárias; `sync_order_columns()` executava `4` `jsonb_set` incondicionais mesmo com `1.386/1.386` pedidos ativos já sincronizados (`474` em TOAST, até `11.277` B) e estava sem `SET search_path TO ''`.
- **Arquivos/objetos alterados:** [20261219001252_optimize_order_metrics_and_sync_triggers.sql](../../supabase/migrations/20261219001252_optimize_order_metrics_and_sync_triggers.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução:** curto-circuito em `refresh_dashboard_metrics_trigger()` preservando recálculo integral sempre que elegibilidade, teste, data, valores, `items`, `status` ou `orderType` mudarem (e substituição de `to_jsonb(OLD/NEW)` por `pg_catalog.jsonb_build_object('order_data', ...)`, validada em `1.493/1.493` pedidos com `test_flag_diff_cnt = 0`); guarda `IS DISTINCT FROM` tipada nas `4` chamadas `jsonb_set` e `SET search_path TO ''` em `sync_order_columns()`.
- **Validação:** corpos, `owner`, `prosecdef`, `proconfig` e `acl` conferidos; `health = 0`; `unused_index` `118 → 117`; `function_search_path_mutable` `19 → 18`. Sem alteração de regras fiscais, emissão ou DML de teste. [Detalhes e reversão na SCE-504/SCE-505](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-504--curto-circuito-e-eliminação-de-to_jsonboldnew-em-refresh_dashboard_metrics_trigger).

## Índices parciais para devoluções e paralelização de selos fiscais (SCE-506)

- **Problema:** `erp/src/pages/utils/nfe/orderFiscalBadge/badgeSupplementLoader.ts` e `api/nfe/order-fiscal-badges.ts` executavam duas consultas sem índice para devoluções vinculadas (`3.387` chamadas cada: `101.609` hits em `linked_order_id` e `331.327` hits em `order_data->>'linkedOrderId'`, `121` hits / `48,859 ms` no `EXPLAIN` inicial) e liam `nfe_documents` (`order_id` e `related_return_order_id`) em série.
- **Arquivos/objetos alterados:** [20261219001615_add_return_order_link_and_people_search_indexes.sql](../../supabase/migrations/20261219001615_add_return_order_link_and_people_search_indexes.sql), `erp/src/pages/utils/nfe/orderFiscalBadge/badgeSupplementLoader.ts` e `api/nfe/order-fiscal-badges.ts`.
- **Solução:** índices parciais `idx_orders_return_linked_order_id` (`16 kB`) e `idx_orders_return_legacy_linked_order_id` (`16 kB`) em `WHERE order_type = 'return'` (sem filtrar `deleted`) e `Promise.all` nas duas leituras independentes de `nfe_documents`.
- **Validação:** `EXPLAIN (ANALYZE, BUFFERS, COSTS)` passou para `Index Only Scan` (`1` read, `1,051 ms`, `Heap Fetches: 0`) em `linked_order_id` e `Index Scan` (`1` read, `0,132 ms`) em `order_data->>'linkedOrderId'`. Vitest `orderFiscalBadgesReturnEndpoint.test.ts` `2/2`; `git diff --check` limpo; zero regressões nos advisors. Sem emissão fiscal ou mudança de regra tributária. [Detalhes na SCE-506](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-506--índices-parciais-para-devoluções-em-publicorders-e-promiseall-em-nfe_documents).

## Script de revisão manual de RLS e `SECURITY DEFINER` fiscais (não executado)

- **Problema identificado (inspeção somente leitura em `hkoxhourxwlddgsfdgws`):** além de `api_usage_logs`/`api_usage_daily`, a conferência ao vivo de `pg_policies` e `pg_proc` revelou exposições abertas a `public`/`anon` em tabelas e RPCs fiscais: `public.sefaz_nsu_control` (`ALL public true/true`), `public.nfe_documents` (`ALL public true/true`), `public.nfe_fiscal_snapshots` (`ALL public true/true`), `public.nfe_sequences` (`ALL public true/true`), `public.inbound_invoices` (`ALL public true/true`, divergente do registro de 16/11 enquanto `inbound_invoice_items` já está restrita a `authenticated, service_role`) e `public.prepare_nfe_fiscal_snapshot(...)` (`SECURITY DEFINER` executável por `PUBLIC`/`anon`, apesar de os chamadores em `api/nfe/*` usarem `getSupabaseSecretKey()`).
- **Causa raiz comprovada:** policies legadas criadas com `roles = {public}` / `USING (true) WITH CHECK (true)` e privilégio default `PUBLIC` em funções `SECURITY DEFINER` com `owner = postgres`.
- **Arquivo criado (fora de `supabase/migrations/`):** [revisao-manual-rls-e-security-definer-2026-12-18.sql](../auditorias/revisao-manual-rls-e-security-definer-2026-12-18.sql) — **nenhuma alteração foi executada no banco remoto**.
- **Solução proposta (blocos comentados para revisão manual):** restrição de `sefaz_nsu_control` (leitura `authenticated, service_role`, escrita `service_role`), `nfe_fiscal_snapshots` e `nfe_sequences` (`service_role`), `nfe_documents` e `inbound_invoices` (`authenticated, service_role`), `REVOKE` de `PUBLIC, anon, authenticated` em `prepare_nfe_fiscal_snapshot` (mantendo `service_role`), consolidação de `ncm_aliases`/`ncm_correlations`/`ncms`, além de pré/pós-checagens, preservação dos `3` guards `55000` e rollback exato.
- **Validações executadas:** leitura ao vivo de `pg_policies`, `pg_proc`, `octet_length(policyname)` (incluindo os 3 nomes truncados em 63 bytes) e `git grep` dos chamadores em `api/`, `erp/src/`, `mobile/src/`, `supabase/functions/` e `digital-catalog/src/`. Nenhuma DDL, DML, `REVOKE`, emissão fiscal ou alteração de CC-e foi executada.

## Autovacuum e `ANALYZE` em `inbound_invoices` e `inbound_invoice_items` (SCE-511)

- **Problema identificado:** na coleta ao vivo de `pg_stat_user_tables` em `hkoxhourxwlddgsfdgws`, `public.inbound_invoices` registrava `last_autoanalyze = null` e `n_live_tup = 5` para `45` linhas reais (`9×` defasada, `1.862` `seq_scan`), e `public.inbound_invoice_items` registrava `last_autoanalyze = null` com `71` tuplas mortas em `372` vivas (`16%`).
- **Causa raiz comprovada:** volume baixo o suficiente para não atingir o limiar padrão de `autovacuum`/`autoanalyze` (`scale_factor = 0,20`, `threshold = 50`), mantendo estimativas de cardinalidade desatualizadas no planejador.
- **Arquivo/objeto alterado:** [20261219002827_optimize_catalog_images_search_and_stale_stats.sql](../../supabase/migrations/20261219002827_optimize_catalog_images_search_and_stale_stats.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução implementada:** ajuste de `autovacuum_vacuum_scale_factor = 0.05`, `autovacuum_vacuum_threshold = 25`, `autovacuum_analyze_scale_factor = 0.05` e `autovacuum_analyze_threshold = 25` nas duas tabelas (além de `product_images` e `dashboard_sales_order_facts`) seguido de `ANALYZE`. Nenhuma mudança de regra fiscal, RLS, snapshot, XML ou emissão.
- **Validações executadas:** `inbound_invoices` atualizou para `n_live_tup = 45` e `inbound_invoice_items` para `n_live_tup = 372` (`last_analyze = 2026-12-19T00:28:27Z`); advisors sem regressões (`health = 0`, `performance = 25/1/117/163`, `security = 41/18/2/10/103/1`). [Detalhes completos da SCE-509 à SCE-511](../auditorias/roadmap-otimizacao-consumo-supabase.md#18122026--índice-de-capa-de-imagens-busca-de-catálogo-com-promoções-e-analyze-sce-509-a-sce-511).

## `autovacuum` e `ANALYZE` em `public.ncm_change_events` (SCE-515)

- **Problema identificado:** `public.ncm_change_events` registrava `last_autoanalyze = null` e `n_live_tup = 1` para `10.539` linhas reais (`10.539×` defasada).
- **Causa raiz comprovada:** carga em lote sem atingir o limiar padrão de `autoanalyze`/`autovacuum` (`0,20` + `50`).
- **Arquivo/objeto alterado:** [20261219003601_optimize_api_usage_logs_and_history_stats.sql](../../supabase/migrations/20261219003601_optimize_api_usage_logs_and_history_stats.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução implementada:** ajuste de `autovacuum_vacuum_insert_scale_factor = 0.05`, `autovacuum_vacuum_insert_threshold = 50`, `autovacuum_analyze_scale_factor = 0.05` e `autovacuum_analyze_threshold = 50` em `public.ncm_change_events` + `ANALYZE` (junto com `api_usage_logs`, `order_status_history`, `app_notifications` e `inventory_moves`). Nenhuma alteração de regra fiscal, XML, emissão ou CC-e.
- **Validações executadas:** `n_live_tup` atualizado para `10.539` (`last_analyze = 2026-12-19T00:36:02Z`); advisors: `health = 0`, `performance = 25/1/115/163` (`unused_index` `117 → 115`), `security = 41/18/2/10/103/1`. [Detalhes completos da SCE-514 à SCE-516](../auditorias/roadmap-otimizacao-consumo-supabase.md#18122026--índice-parcial-em-api_usage_logs-estatísticas-de-tabelas-históricas-e-projeção-de-timeline-sce-514-a-sce-516).

## `ANALYZE` em `8` tabelas fiscais sem estatísticas recentes (SCE-517)

- **Problema identificado:** `nfe_fiscal_snapshots` (`n_live_tup = 27`), `nfe_document_items` (`53`), `nfe_operation_drafts` (`0`, `2.300` `seq_scan`), `nfe_operation_draft_lines` (`0`), `nfe_document_events` (`1`, `2.352` `seq_scan`), `nfe_order_edit_replacements` (`0`, `6.207` `seq_scan`), `nfe_order_edit_pending_reviews` (`0`) e `inbound_manifestation_events` (`7`) estavam com `last_analyze = null AND last_autoanalyze = null`.
- **Causa raiz comprovada:** baixo volume de alterações frente aos limiares padrão de `autoanalyze`.
- **Arquivo/objeto alterado:** [20261219003839_analyze_remaining_tables_and_tune_telemetry_autovacuum.sql](../../supabase/migrations/20261219003839_analyze_remaining_tables_and_tune_telemetry_autovacuum.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução implementada:** `ANALYZE` nas `8` tabelas fiscais (além de `15` tabelas operacionais/catálogo, sem alteração de regra fiscal, XML, RLS ou emissão).
- **Validações executadas:** `nfe_fiscal_snapshots` `27 → 178`, `nfe_document_items` `53 → 240`, `nfe_operation_drafts` `0 → 27`, `nfe_document_events` `1 → 13`, `nfe_order_edit_replacements` `0 → 1`; advisors: `health = 0`, `performance = 25/1/114/163` (`unused_index` `115 → 114`), `security = 41/18/2/10/103/1`. [Detalhes da SCE-517/SCE-518](../auditorias/roadmap-otimizacao-consumo-supabase.md#18122026--analyze-em-23-tabelas-restantes-vacuum-em-whatsapp_messages-e-projeção-de-serviços-sce-517-e-sce-518).

## Gatilho `assign_order_index()` em `public.orders` (SCE-519)

- **Problema identificado:** `public.assign_order_index()` (`BEFORE INSERT` em `public.orders`, inclusive devoluções comerciais) executava `to_jsonb(NEW)` duas vezes e checava unicidade de `order_data->>'orderIndex'` com `Seq Scan` nas `1.493` linhas (`2.609` hits, `13,678 ms`) sem usar `orders_order_index_unique`.
- **Causa raiz comprovada:** ausência do predicado parcial `(order_data ->> 'orderIndex') ~ '^[1-9][0-9]{0,5}$'` do índice único `orders_order_index_unique` e `search_path` mutável.
- **Arquivo/objeto alterado:** [20261219004157_optimize_assign_order_index_and_search_paths.sql](../../supabase/migrations/20261219004157_optimize_assign_order_index_and_search_paths.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução implementada:** único `pg_catalog.jsonb_build_object('order_data', NEW.order_data)`, repetição do predicado parcial `~ '^[1-9][0-9]{0,5}$'` preservando a semântica de `NULL` em `!~`, e `SET search_path TO ''` (também aplicado em `fn_generate_sku_prefix` e `calculate_withdrawal_unit_cost(uuid, uuid, timestamptz)` na `SCE-520`). Nenhuma alteração de numeração fiscal (`nfe_sequences`), XML, emissão ou CC-e.
- **Validações executadas:** `EXPLAIN` caiu de `Seq Scan` **`2.609` hits / `13,678 ms`** para **`Index Scan using orders_order_index_unique`**, **`2` hits (`-99,92%`) / `0,147 ms` (`93×` mais rápida)**; `test_flag_diff_cnt = 0` em `1.493/1.493` pedidos; `function_search_path_mutable` **`18 → 15`**. [Detalhes na SCE-519/SCE-520](../auditorias/roadmap-otimizacao-consumo-supabase.md#18122026--gatilho-assign_order_index-orders_order_index_unique-e-search_path-sce-519-e-sce-520).

## Remoção de `to_jsonb(NEW)` em `enqueue_return_fiscal_emission_job()` e guards de código/SKU (SCE-521 a SCE-523)

- **Problema identificado:** `enqueue_return_fiscal_emission_job()` chamava `pg_catalog.to_jsonb(NEW)` na linha inteira de `public.orders` ao concluir devolução; `guard_product_commercial_code` e `guard_variation_commercial_sku` faziam `Seq Scan` (`185` hits, `171,861 ms`) e varredura de índice (`59` hits, `20,550 ms`) por falta dos predicados parciais; `record_api_usage_atomic` (`SECURITY DEFINER`) estava sem `SET search_path`.
- **Arquivo/objeto alterado:** [20261219004501_optimize_code_sku_guards_return_trigger_and_search_paths.sql](../../supabase/migrations/20261219004501_optimize_code_sku_guards_return_trigger_and_search_paths.sql) (aplicada em `hkoxhourxwlddgsfdgws`).
- **Solução implementada:** substituído `pg_catalog.to_jsonb(NEW)` por `pg_catalog.jsonb_build_object('order_data', NEW.order_data)` em `enqueue_return_fiscal_emission_job()`, criado `idx_products_normalized_code` (`32 kB`) + predicados parciais nos guards de código/SKU, e fixado `SET search_path TO ''` em `record_api_usage_atomic`, `next_order_index`, `parse_order_metric_date` e `trg_auto_generate_sku`. Nenhuma alteração de regra fiscal, XML, emissão ou CC-e.
- **Validações executadas:** `products` **`185 → 2` hits (`171,861 → 3,867 ms`)**, `product_variations` **`59 → 2` hits (`20,550 → 2,093 ms`)**, `function_search_path_mutable` **`15 → 11`**; `owner`, `secdef`, `proconfig` e `acl` conferidos. [Detalhes na SCE-521/SCE-523](../auditorias/roadmap-otimizacao-consumo-supabase.md#18122026--guards-de-códigosku-gatilho-de-retorno-e-search_path-sce-521-a-sce-523).
