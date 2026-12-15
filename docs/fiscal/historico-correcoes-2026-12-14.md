# Histórico de correções fiscais — 14/12/2026

## Elegibilidade da Lixeira em lote

### Problema e causa raiz

O fingerprint da RPC `public.get_products_trash_eligibility(uuid[])` acumulava 119 chamadas, 138,6 s de execução e 4.939.159 acertos de buffers compartilhados desde o reset de estatísticas de 10/12. A função percorria cada ID recebido e chamava `app_private.get_product_trash_impediment`, que repetia verificações de estoque, pedidos, movimentos, documentos de entrada, compras e referências históricas por produto. Os contadores medem trabalho acumulado no banco; não equivalem a RAM, disco físico ou custo oficial.

### Solução aplicada

A migration [20261214124227_optimize_product_trash_eligibility_batch.sql](../../supabase/migrations/20261214124227_optimize_product_trash_eligibility_batch.sql) substituiu apenas a RPC por verificações em lote. Ela mantém as mensagens e a prioridade dos impedimentos, a ordem e duplicatas da lista recebida, IDs nulos, verificação de permissão, estoque e vínculos a devoluções, vendas, movimentos, documentos fiscais, compras, variações e snapshots JSON. A execução é somente de leitura e continua usando o mesmo `SECURITY DEFINER`, `search_path` vazio, `row_security=off` e ACL: `authenticated` pode executar e `anon` não.

ERP e aplicativo chamam a mesma RPC; nenhum cliente ou OTA foi alterado. Não houve alteração de linhas comerciais ou fiscais.

### Arquivos e validações

- `supabase/migrations/20261214124227_optimize_product_trash_eligibility_batch.sql`: migration aplicada no projeto operacional `hkoxhourxwlddgsfdgws`, versão remota `20261214124227`.
- `supabase/migrations/20261212171500_optimize_supabase_cpu_ram_and_maintenance.sql:405`: ajustada a comparação do campo UUID `catalog_variation_repair_map.new_variation_id`; esta migration maior continua sem aplicação. Ela contém outras operações fora do escopo seguro e não foi usada para a alteração remota.
- `docs/fiscal/README.md:3,11`, este histórico e `docs/auditorias/roadmap-otimizacao-consumo-supabase.md:23196`: registro e índice da correção.

Antes da aplicação, o catálogo remoto confirmou o hash da definição anterior (`33b73d6d539e5688cdb843bd94b1dfb4`), proprietário `postgres`, configuração de segurança, ACL, tabelas e tipos referenciados. A migration [nas linhas 1–507](../../supabase/migrations/20261214124227_optimize_product_trash_eligibility_batch.sql#L1) incluiu esses controles como preflight. Após a aplicação, o catálogo confirmou a versão, novo hash (`170315f6a01550dc7c8a8a154134035e`), proprietário, configuração e ACL esperados. O advisor de performance não apontou a RPC; o advisor de segurança mantém o aviso `authenticated_security_definer_function_executable` para a função exposta. Esse aviso corresponde ao `SECURITY DEFINER` e à permissão `authenticated` que já existiam; não houve ampliação de ACL e a verificação de permissão interna foi mantida. `git diff --check` foi executado. Testes funcionais não foram executados nesta solicitação; não foi feita comparação dinâmica das respostas antes/depois nem medição posterior de RAM, I/O ou blocos da RPC. Portanto, a economia real ainda precisa ser confirmada pelos contadores naturais após uso da Lixeira.

### Reversão

Restaurar a definição anterior da RPC `public.get_products_trash_eligibility(uuid[])` a partir da migration [20261013193600_product_trash_lifecycle.sql](../../supabase/migrations/20261013193600_product_trash_lifecycle.sql). A reversão também exige uma nova migration; não apagar o histórico remoto.

## Datas e filtros de montagem na Logística

### Problema e causa

Na coleta de 14/12 às 10h33 BRT, as duas formas de chamada de `list_order_schedule_ids` somavam 1.107 execuções e 1.296,2 s desde 10/12 às 10h06 BRT. O tempo reúne vários escopos e versões. O resolvedor construía um objeto com horários e opções mesmo quando havia uma única data. Entre 1.283 candidatos após as exclusões iniciais, 1.097 não tinham lista de agendamentos e 1.096 desses também não tinham alternativas. O seletor ainda montava texto para buscas vazias e podia classificar montagem mesmo com outro tipo já aceito.

### Alteração no Supabase operacional

A [migration 20261214134354](../../supabase/migrations/20261214134354_reduce_schedule_date_and_assembly_filter_work.sql) foi aplicada no projeto `hkoxhourxwlddgsfdgws`. O arquivo contém as seguintes mudanças.

- Linhas 1–30 conferem as definições de origem, os auxiliares de data e busca e a comparação determinística.
- Linhas 32–116 de `order_operational_schedule_date` usam a data primária sem montar opções quando o agendamento é um objeto sem alternativas. Mantêm a segunda normalização, a preferência de data, as pendências e os campos de contingência. O caminho completo atende alternativas e formatos não estruturados. Os indicadores do Atendimento também usam esse resolvedor.
- Linhas 118–268 de `order_schedule_appointment_matches` mantêm a exigência de item vinculado, dispensam a classificação se o tipo já inclui o agendamento e pulam a busca por item apenas com termo nulo ou vazio.
- Linhas 270–400 de `order_schedule_matches` aplicam o mesmo critério aos pedidos sem lista de agendamentos. Evitam datas descartadas nas montagens e calculam hoje e amanhã quando necessários. Permanecem as exclusões de pedidos de teste e cancelados, inclusive nos caminhos de ERP e app.

### Conferência e reversão

O catálogo confirmou a versão e as três definições completas, com proprietário `postgres`, `STABLE`, execução com direitos do chamador, `search_path` vazio e as mesmas permissões. RLS segue ativa em `orders` e `settings`. A coleta de avisos de segurança, desempenho e saúde manteve os mesmos grupos e contagens. A conferência consistiu em revisão de código, plano estimado do filtro e metadados. Não foram executados testes funcionais nem escritas comerciais ou fiscais. O efeito em tempo, RAM e I/O ainda não foi medido em janelas comparáveis.

Para reverter, restaurar em nova migration apenas as funções correspondentes de [20261104225650](../../supabase/migrations/20261104225650_order_schedule_server_filters.sql#L49), [20261210133733](../../supabase/migrations/20261210133733_skip_unneeded_schedule_item_checks.sql#L35) e [20261212131944](../../supabase/migrations/20261212131944_skip_unneeded_legacy_agenda_dates.sql#L24). Registro de consumo no ciclo SCE-444 do roteiro e entrada nas referências atuais de `docs/fiscal/README.md`.

## Contagem dos rascunhos no sino

### Problema e causa

A função `public.notification_draft_order_count()` descobria os status distintos com uma consulta recursiva a cada atualização. Desde 10/12 às 10h06 BRT, a chamada acumulou 5.712 execuções, 371,0 s e 1.620.636 acertos em blocos compartilhados. A amostra inclui versões anteriores. Havia 27 candidatos entre 1.447 pedidos antes de verificar o documento, os marcadores de teste e o status efetivo.

### Alteração e conferência

Na [migration 20261214134802](../../supabase/migrations/20261214134802_index_live_draft_notification_candidates.sql), as linhas 1–26 protegem as definições e a comparação de status. As linhas 28–31 criam o índice parcial `idx_orders_live_draft_candidates` sobre o ID de pedidos com `deleted IS NOT TRUE` e status nulo, vazio após remover espaços ou igual a `draft` após remover espaços. As linhas 33–50 substituem a descoberta recursiva pelo mesmo predicado do índice. A leitura conserva as regras de pedido válido, os campos legados de `order_data`, a exclusão e `order_list_is_test`. O índice não contém o JSON nem avalia os marcadores durante gravações.

O histórico do projeto operacional confirmou a versão. O catálogo confirmou corpo idêntico, proprietário, permissões, execução com direitos do chamador, limite de 20 s, RLS e índice válido de 16 KiB. O `EXPLAIN` do corpo passou de custo estimado 699,94 com recursão para 20,96 com leitura do índice parcial. A diferença é uma estimativa do planejador. Não executei testes funcionais nem medi tempo, I/O ou RAM após a mudança. Os avisos dos verificadores mantiveram os mesmos grupos e quantidades.

Para reverter a função, restaurar somente [a contagem anterior](../../supabase/migrations/20261210194533_bound_draft_count_and_reuse_assembly_classification.sql#L20) em nova migration. O índice aditivo pode permanecer, com pequeno custo de manutenção. Registro de consumo no ciclo SCE-445 e entrada nas referências atuais de `docs/fiscal/README.md`.

## Data ausente na lista de vendas

### Problema e causa

A listagem de pedidos ordenada por data usava `order_list_date_key` também para registros sem `order_data.date`. A função verificava o formato da data por expressão regular antes de recorrer à data de criação. Em 14/12, 654 das 1.301 vendas com `deleted IS NOT TRUE` não tinham data no JSON. O total não equivale à quantidade examinada em cada carregamento.

### Solução

Na [migration 20261214140311](../../supabase/migrations/20261214140311_skip_null_order_date_pattern.sql), linhas 1–19 conferem as definições anteriores do seletor e da função de data. Nas linhas 21–37, uma data nula usa diretamente a mesma conversão de `created_at` e o mesmo fallback vazio da definição anterior. Datas preenchidas continuam no caminho anterior, inclusive formatos legados. A função é usada pela RPC compartilhada `list_order_page_ids`, chamada pelo ERP e aplicativo quando o filtro ou a ordenação usa essa data.

### Validações e reversão

A migration foi aplicada no projeto operacional. O plano estimado de uma listagem ordenada por data indicava avaliação da função antes do limite. O catálogo confirmou versão, corpo instalado, proprietário, execução com direitos do chamador, `search_path`, permissões e RLS. A análise do código mostra que a comparação por formato é dispensada para data nula, mas não mede o tempo real, RAM ou disco. A suíte focada de ERP e app concluiu 45 testes locais com respostas simuladas, sem comprovar comportamento do PostgreSQL. Não foram feitas alterações em dados nem comparação funcional remota nesta rodada. Para reverter, uma nova migration pode restaurar [a função anterior](../../supabase/migrations/20261104221742_order_server_filters.sql#L21). O consumo está registrado como SCE-446 no roteiro.

## Atualização da Agenda no aplicativo

### Problema e causa

Ao abrir a Agenda ou a Logística do aplicativo após uma sincronização anterior, `useScopedOrderSchedule` iniciava uma consulta e também recebia o horário antigo pelo resumo da fila. Como o horário observado começava vazio, o aplicativo iniciava uma segunda consulta e cancelava a primeira. A inscrição no resumo também fazia leituras locais da fila, mesmo que a tela só precisasse saber de uma nova conclusão.

### Alteração e validação

- [offlineSyncManager.ts](../../mobile/src/services/offline/offlineSyncManager.ts#L41) mantém ouvintes para novas conclusões de sincronização. A revisão em memória diferencia uma conclusão nova de um resumo atrasado e não depende de duas rodadas terem horários distintos. O processamento da fila e o resumo usado pelos outros consumidores continuam disponíveis.
- [useScopedOrderSchedule.ts](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.ts#L92) passa a usar esse aviso. A consulta inicial, os eventos em tempo real, a atualização ao reconectar e a leitura do cache offline permanecem.
- [offlineSyncManager.completedSync.test.ts](../../mobile/src/services/offline/offlineSyncManager.completedSync.test.ts#L49) cobre a sincronização anterior, a conclusão durante a inscrição, o resumo atrasado, horários iguais, um pedido sincronizado, falha, desligamento e cancelamento do observador.
- [useScopedOrderSchedule.test.tsx](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.test.tsx#L93) cobre a consulta inicial, a atualização após nova conclusão, o evento em tempo real, a recuperação da conexão e a limpeza das inscrições.

Passaram 15 testes locais do aplicativo e 11 testes locais das consultas do ERP. Eles usam simulações e não comprovam sincronização com o Supabase ou execução em telefone físico. A alteração fica no repositório; não houve publicação OTA. Para reverter, restaurar os trechos acima do serviço e do hook. O consumo e a limitação das métricas estão registrados no ciclo SCE-447.

## Criação de evento na Agenda

### Problema e causa

Após criar um evento, a Agenda do aplicativo chamava `reload`, que além do calendário consultava novamente os pedidos e atualizava seus resumos. A criação em `createCalendarEvent` grava o evento em `calendar_events` ou na fila local, e atualiza o cache de eventos; não modifica pedidos. A consulta adicional da Agenda era, portanto, independente da criação do evento.

### Alteração e validação

- [useAgendaData.ts:24](../../mobile/src/features/schedule/hooks/useAgendaData.ts#L24) expõe uma atualização apenas dos eventos, preservando a leitura e a conciliação já existentes. A atualização manual e o método de recarga completa continuam disponíveis.
- [AgendaScreen.tsx:41](../../mobile/src/features/schedule/screens/AgendaScreen.tsx#L41) e [AgendaScreen.tsx:238](../../mobile/src/features/schedule/screens/AgendaScreen.tsx#L238) usam essa atualização após a criação. A atualização de pedidos por evento em tempo real, reconexão e sincronização não foi alterada.
- [AgendaScreen.test.tsx:82](../../mobile/src/features/schedule/screens/AgendaScreen.test.tsx#L82) cobre a atualização após criação, a atualização manual, falha da leitura e o filtro de entregas.
- Este histórico, [README.md](README.md#referências-atuais) e o [ciclo SCE-448](../auditorias/roadmap-otimizacao-consumo-supabase.md#14122026--evitar-recarregar-pedidos-ao-criar-evento-na-agenda-sce-448) registram o ajuste.

Passaram 15 testes em três suítes Vitest do aplicativo, mais o teste existente que simula criação e sincronização de evento offline. Usam simulações; não comprovam execução em telefone físico nem no banco remoto. Não houve alteração de dados fiscais, schema ou políticas. O código está local, sem publicação OTA. Para reverter, remover a atualização exclusiva de eventos e restaurar a chamada de `reload` na tela, preservando as demais alterações da Agenda.

## Busca de produtos no pedido e nos vínculos de entrada

**Atualização em 15/12/2026.** As alterações estão na `main` no commit `eecb9b905`. O aplicativo Android foi publicado no canal `production`, runtime `1.6.2`, no grupo OTA `1a1e2ca4-cc2a-4ac0-8e91-40f43b166284`. As observações sobre código local e ausência de publicação abaixo descrevem o momento original da correção.

**Problema e causa.** A busca do pedido iniciava leituras mesmo com campos preenchidos fechados. A fila de validação permanecia ocupada pela rede e o cancelamento do efeito só ocultava respostas antigas. Os seletores consultavam primeiro a tabela de variações e podiam trazer novamente seus IDs. Para procurar kits, o pedido repetia a consulta de catálogo misto mesmo sem composição legada ativa. No app, a referência de todas as linhas de entrada disparava as buscas de todas elas. A inspeção de `information_schema.columns` também confirmou que o produto pai usa `code` e `marketplace_title`, que `sku` pertence a `product_variations` e que essa relação não tem coluna `deleted`.

**Mudança.** No ERP, as duas apresentações do formulário de venda e os campos compartilhados em compras, entradas, estoque, etiquetas e componentes pesquisam somente quando abertos. O resolver entrega os valores antes da consulta. A troca do termo, o fechamento, a desmontagem e o prazo da consulta interrompem o trabalho pendente. A lista mostra até cinco sugestões após pelo menos três caracteres úteis e 300 ms. O ERP mantém a seleção pelo código pai. No aplicativo nativo foram revisadas as buscas de composição, ajustes, movimentações, recebimento e vínculos. Não há criador nativo de venda equivalente ao do ERP. As buscas do app trazem colunas específicas sem carregar fotos e categorias desnecessárias. A alteração de uma linha da nota preserva as buscas das demais se fornecedor, vínculos, modo e texto permanecerem iguais. A pesquisa de um SKU específico na composição considera a variação antes de cortar a lista. As telas dedicadas de seleção mantêm os limites próprios.

**Supabase.** A migration `20261214182057` foi conferida e aplicada em `public` no projeto `hkoxhourxwlddgsfdgws`. Os históricos de origem, definições e permissões foram verificados. A função `search_order_composition_suggestions` executa com as permissões do chamador, RLS ativa e acesso restrito a usuários autenticados e ao serviço. Sem composições legadas ativas visíveis, encerra a leitura antes de pesquisar o catálogo. Com elas, conserva o limite misto de 15 e a ordem original, retornando apenas as colunas usadas. Os produtos compostos da tabela de produtos continuam no fluxo comum. Para reverter o uso, voltar o chamador à busca mista original. Não houve alteração de registros operacionais, cálculo fiscal, emissão, regras de permissão ou políticas de acesso.

**Consultas.** A busca curta une o filtro de variações à consulta de pais. Com filtros codificados acima de 5.000 caracteres, mantém as etapas separadas para controlar o tamanho da URL. A versão sem essa proteção falhou com 10.352 caracteres no teste remoto. Permanecem janelas limitadas de pais para preservar as cinco primeiras sugestões após tratar variações e excluir vínculos. O assistente de produtos dos dois clientes passa a usar os nomes reais das colunas, pesquisa o SKU na variação e exclui produtos removidos ao carregar a ficha. A leitura de custos depende da permissão, inclusive na projeção da ficha. A Lixeira do assistente no app exige exclusão explícita.

**Arquivos e linhas.** As posições abaixo usam a versão após a alteração. Para exclusões isoladas, indicam a posição da linha retirada.

| Arquivo | Linhas |
| --- | --- |
| [`docs/estoque/guia-pratico/README.md`](../../docs/estoque/guia-pratico/README.md#L7) | 7, 9, 67, 69, 97, 99, 219 |
| [`docs/estoque/guia-pratico/gerar_guia.py`](../../docs/estoque/guia-pratico/gerar_guia.py#L558) | 558, 637, 682, 774 |
| [`erp/src/components/ProductAutocomplete.ai.test.tsx`](../../erp/src/components/ProductAutocomplete.ai.test.tsx#L15) | 15 |
| [`erp/src/components/ProductAutocomplete.form.test.tsx`](../../erp/src/components/ProductAutocomplete.form.test.tsx#L4) | 4–5, 8, 11–77, 80, 96, 126–159 |
| [`erp/src/components/hooks/useProductAutocomplete.ts`](../../erp/src/components/hooks/useProductAutocomplete.ts#L8) | 8, 91, 93, 102, 105, 111, 114 (remoção), 115–119, 122 (remoção), 123–128, 135–137, 139, 145–149, 152, 157–163, 201, 203, 211, 214, 235, 237, 239, 252–253, 255, 278, 297, 299 (remoção), 300, 313–314, 334–335 |
| [`erp/src/components/selectors/ProductAutocomplete.tsx`](../../erp/src/components/selectors/ProductAutocomplete.tsx#L11) | 11, 17, 107, 145–146, 184–193, 360–362, 376 |
| [`erp/src/components/selectors/productAutocompleteUtils.tsx`](../../erp/src/components/selectors/productAutocompleteUtils.tsx#L33) | 33, 56, 62, 66–67 |
| [`erp/src/pages/App/SalesOrder/ItemsTable/BodyRowDesktop.tsx`](../../erp/src/pages/App/SalesOrder/ItemsTable/BodyRowDesktop.tsx#L294) | 294 (remoção) |
| [`erp/src/pages/App/SalesOrder/ItemsTable/BodyRowMobile.tsx`](../../erp/src/pages/App/SalesOrder/ItemsTable/BodyRowMobile.tsx#L267) | 267 (remoção) |
| [`erp/src/pages/App/Stock/LabelPrinting/components/LabelMobileProductPicker.tsx`](../../erp/src/pages/App/Stock/LabelPrinting/components/LabelMobileProductPicker.tsx#L52) | 52 (remoção) |
| [`erp/src/pages/App/Stock/LabelPrinting/components/label-queue/LabelQueueCard.tsx`](../../erp/src/pages/App/Stock/LabelPrinting/components/label-queue/LabelQueueCard.tsx#L243) | 243 (remoção) |
| [`erp/src/pages/App/Stock/Movements/modals/ManualStockAdjustmentModal.tsx`](../../erp/src/pages/App/Stock/Movements/modals/ManualStockAdjustmentModal.tsx#L340) | 340 (remoção) |
| [`erp/src/pages/utils/productService/mapping/productFilterBuilder.ts`](../../erp/src/pages/utils/productService/mapping/productFilterBuilder.ts#L3) | 3, 55–56, 58–61, 115–121, 126, 129–130, 132, 135–136, 194–195 |
| [`erp/src/pages/utils/productService/productFilterBuilder.test.ts`](../../erp/src/pages/utils/productService/productFilterBuilder.test.ts#L14) | 14–51, 211, 353 (remoção), 366 |
| [`erp/src/pages/utils/productService/queries/compositionAvailability.ts`](../../erp/src/pages/utils/productService/queries/compositionAvailability.ts#L86) | 86, 102–104, 112 |
| [`erp/src/pages/utils/productService/queries/productQueryService.ts`](../../erp/src/pages/utils/productService/queries/productQueryService.ts#L2) | 2, 99–100, 118–120, 128–130, 224, 239, 259–261, 272–274, 292, 296 |
| [`erp/src/services/aiAgent/__tests__/agentSearchAudit.test.ts`](../../erp/src/services/aiAgent/__tests__/agentSearchAudit.test.ts#L32) | 32–35 |
| [`erp/src/services/aiAgent/__tests__/productAgentTools.test.ts`](../../erp/src/services/aiAgent/__tests__/productAgentTools.test.ts#L142) | 142, 206 |
| [`erp/src/services/aiAgent/productAgentToolMappers.ts`](../../erp/src/services/aiAgent/productAgentToolMappers.ts#L100) | 100–109 |
| [`erp/src/services/aiAgent/productAgentTools.ts`](../../erp/src/services/aiAgent/productAgentTools.ts#L2) | 2, 26, 67, 84, 88, 114, 181–187, 189, 191–193, 196, 200, 213, 222, 248 (remoção) |
| [`mobile/src/features/compositions/components/CompositionItemsTab.tsx`](../../mobile/src/features/compositions/components/CompositionItemsTab.tsx#L6) | 6, 100 |
| [`mobile/src/features/compositions/hooks/useCompositionProductSearch.ts`](../../mobile/src/features/compositions/hooks/useCompositionProductSearch.ts#L3) | 3, 6–10, 26–27, 33, 39–44, 46–47, 62, 71, 81, 84 |
| [`mobile/src/features/products/modals/tabs/__tests__/ProductFormCompositionTab.test.tsx`](../../mobile/src/features/products/modals/tabs/__tests__/ProductFormCompositionTab.test.tsx#L21) | 21 |
| [`mobile/src/features/products/modals/tabs/general/ProductFormCompositionTab.tsx`](../../mobile/src/features/products/modals/tabs/general/ProductFormCompositionTab.tsx#L20) | 20, 55–57, 63–64, 66 (remoção), 78, 81, 84 (remoção), 85, 96, 220, 225 |
| [`mobile/src/features/products/services/__tests__/mobileProductCompositionService.test.ts`](../../mobile/src/features/products/services/__tests__/mobileProductCompositionService.test.ts#L75) | 75–77, 107–119 |
| [`mobile/src/features/products/services/__tests__/mobileProductFetchService.test.ts`](../../mobile/src/features/products/services/__tests__/mobileProductFetchService.test.ts#L21) | 21–67 |
| [`mobile/src/features/products/services/compositions/mobileProductCompositionAvailability.ts`](../../mobile/src/features/products/services/compositions/mobileProductCompositionAvailability.ts#L5) | 5, 38–40, 42 |
| [`mobile/src/features/products/services/compositions/mobileProductCompositionService.ts`](../../mobile/src/features/products/services/compositions/mobileProductCompositionService.ts#L3) | 3–4, 22–35, 38–39, 41, 45, 49, 100 |
| [`mobile/src/features/products/services/products/mobileProductFetchService.ts`](../../mobile/src/features/products/services/products/mobileProductFetchService.ts#L5) | 5–6, 30–31, 45, 59–61, 63, 65–75, 134–147, 228–230, 238, 241–242, 244, 258, 278–280, 299, 328, 377–378, 386 |
| [`mobile/src/features/products/services/products/mobileProductSummaryMapper.ts`](../../mobile/src/features/products/services/products/mobileProductSummaryMapper.ts#L27) | 27, 43, 85 |
| [`mobile/src/features/stock/inventory/modals/InventoryProductSearchModal.tsx`](../../mobile/src/features/stock/inventory/modals/InventoryProductSearchModal.tsx#L23) | 23 |
| [`mobile/src/features/stock/inventory/modals/InventoryProductSearchModalContent.tsx`](../../mobile/src/features/stock/inventory/modals/InventoryProductSearchModalContent.tsx#L17) | 17, 150, 157, 170, 187 |
| [`mobile/src/features/stock/invoices/modals/inbound-mappings/hooks/useInboundMappingSearches.ts`](../../mobile/src/features/stock/invoices/modals/inbound-mappings/hooks/useInboundMappingSearches.ts#L1) | 1–2, 13, 38, 53, 69, 146–154, 156–158, 165–216, 218–221 |
| [`mobile/src/features/stock/invoices/modals/inbound-mappings/hooks/useInboundQuickRegistration.ts`](../../mobile/src/features/stock/invoices/modals/inbound-mappings/hooks/useInboundQuickRegistration.ts#L6) | 6 (remoção), 7, 62–64, 69, 72 (remoção), 77, 83–84, 91 (remoção), 92, 103, 106 |
| [`mobile/src/features/stock/moves/components/StockProductSearchFilter.tsx`](../../mobile/src/features/stock/moves/components/StockProductSearchFilter.tsx#L12) | 12–13, 16–19, 37–38, 41–43, 48–50, 52 (remoção), 53–62, 64, 68–72, 110, 113, 140 |
| [`mobile/src/features/stock/moves/modals/ManualStockAdjustmentModal.tsx`](../../mobile/src/features/stock/moves/modals/ManualStockAdjustmentModal.tsx#L19) | 19, 168, 172, 184–186, 188, 201, 204, 429–430, 434 |
| [`mobile/src/features/stock/receipts/modals/NewGoodsReceiptModal.tsx`](../../mobile/src/features/stock/receipts/modals/NewGoodsReceiptModal.tsx#L423) | 423 |
| [`mobile/src/services/aiAgent/__tests__/productAgentTools.test.ts`](../../mobile/src/services/aiAgent/__tests__/productAgentTools.test.ts#L119) | 119 |
| [`mobile/src/services/aiAgent/productAgentService.ts`](../../mobile/src/services/aiAgent/productAgentService.ts#L9) | 9, 107, 109–113, 118–119, 123, 129 (remoção), 137, 169–186, 204 (remoção), 205, 224 (remoção), 241 (remoção), 247 (remoção), 251 (remoção), 254, 258–260, 265, 269, 273 |
| [`mobile/src/services/stock/inventory/inventoryScopeService.ts`](../../mobile/src/services/stock/inventory/inventoryScopeService.ts#L18) | 18, 116, 118, 124–125, 234, 237, 239–240, 243–244, 283 |
| [`mobile/src/services/stock/invoices/inboundInvoiceCatalogLookupService.test.ts`](../../mobile/src/services/stock/invoices/inboundInvoiceCatalogLookupService.test.ts#L63) | 63, 66–68 |
| [`mobile/src/services/stock/invoices/inboundInvoiceCatalogLookupService.ts`](../../mobile/src/services/stock/invoices/inboundInvoiceCatalogLookupService.ts#L4) | 4, 34–35, 46–47, 50, 53–54, 267, 272, 283 |
| [`mobile/src/services/stock/manualStockAdjustmentService.ts`](../../mobile/src/services/stock/manualStockAdjustmentService.ts#L8) | 8, 65, 68, 72, 75, 131 |
| [`shared-utils/ai-agent/agentProductSearch.ts`](../../shared-utils/ai-agent/agentProductSearch.ts#L6) | 6, 9 (remoção), 42 |
| [`shared-utils/products/core/productListSearch.ts`](../../shared-utils/products/core/productListSearch.ts#L6) | 6–7, 76–84 |
| [`shared-utils/schemas/products/productAutocompleteFormSchema.ts`](../../shared-utils/schemas/products/productAutocompleteFormSchema.ts#L4) | 4–8, 11 |
| [`shared-utils/schemas/stock/inboundProductLinkFormSchemas.ts`](../../shared-utils/schemas/stock/inboundProductLinkFormSchemas.ts#L4) | 4, 9 |
| [`shared-utils/stockGuide.json`](../../shared-utils/stockGuide.json#L4) | 4 |
| [`erp/src/pages/utils/__tests__/orderProductAutocomplete.remote.test.ts`](../../erp/src/pages/utils/__tests__/orderProductAutocomplete.remote.test.ts#L1) | 1–134 |
| [`erp/tests/mobile-forms/mobileProductAutocomplete.test.tsx`](../../erp/tests/mobile-forms/mobileProductAutocomplete.test.tsx#L1) | 1–82 |
| [`supabase/migrations/20261214182057_skip_catalog_scan_for_empty_order_compositions.sql`](../../supabase/migrations/20261214182057_skip_catalog_scan_for_empty_order_compositions.sql#L1) | 1–51 |
| [Índice fiscal](README.md) | 9 |
| [Inventário de formulários](../forms/migracao-rhf-zod-2026-10-14.md) | 3–7 |
| [Auditoria SCE-449](../auditorias/roadmap-otimizacao-consumo-supabase.md#14122026--busca-de-produtos-do-pedido-e-campos-compartilhados-sce-449) | 23270–23280 |
| [Guia servido pelo ERP](../../erp/public/guias/guia-pratico-estoque.pdf) e [cópia de saída](../../output/pdf/guia-pratico-do-estoque.pdf) | Páginas 8, 14, 18 e 24, mais a data de edição no rodapé |

**Validações.** Passaram 117 testes locais distintos de Vitest/RTL. Foram 66 de componentes, serviços e seleção no ERP, 35 do app, três de hooks móveis e 13 das ferramentas de produtos nos dois clientes. A suíte móvel das ferramentas, repetida nas duas configurações, foi contada uma vez. O teste de integração autenticado e somente leitura também passou. Em quatro termos, a comparação das consultas de IDs registrou 8 chamadas antes e 6 depois e uma estimativa de 12.850 e 4.730 bytes de JSON, com os mesmos IDs de produtos e variações e a mesma ordem dos pais. A projeção de pedido, três projeções móveis, o escopo das fichas sem custo e a leitura do app por código e SKU responderam no projeto operacional. Houve um timeout de SKU numa tentativa, seguido de sucesso na repetição sem aumentar o limite. A comparação de kits passou sem composição legada ativa. A execução com kits ativos continua sem prova dinâmica. Não houve gravação de teste nem chamada à SEFAZ.

As duas cópias do guia têm 140 páginas e o mesmo SHA-256 `1E3E20F6465829AA6B7B7CC1C65FC007340B206A686678A132296C10E3440574`. As páginas alteradas foram renderizadas e revisadas. Os menus usam `stockGuide.path` e o caminho respondeu como PDF no ERP da porta 5173.

**Limites.** Os testes adicionais de `InboundQuickRegister` e `PurchaseItemsSection` tiveram 40 falhas em 47 testes, as mesmas com o código anterior carregado pelo Vitest e com o atual. Elas envolvem controles esperados por essas suítes, como Cadastro rápido e Quantidade. O TypeScript global do ERP esgotou a memória. A compilação restrita encontrou 11 erros em seis dependências fora dos arquivos alterados. A verificação global do app também encontrou erros fora do recorte. Não houve teste de ponta a ponta no navegador, validação em telefone físico, deploy do ERP ou OTA. A medição das respostas de IDs não representa a economia de RAM, disco ou tráfego total.
