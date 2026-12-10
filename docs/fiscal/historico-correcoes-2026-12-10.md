# Histórico de correções fiscais de 10/12/2026

## Resumos comerciais de pedidos agrupam leituras

**Problema e causa.** A consulta comercial usada na listagem e na agenda repetia três buscas no banco para cada pedido da página. Os planos confirmaram a repetição nas leituras de itens, pagamentos e operações de entrega.

**Solução.** A função seleciona os pedidos visíveis e agrupa as três relações por pedido. Ela mantém o marcador de resumo, a exclusão dos campos fiscais já removidos do resumo e a hidratação comercial por ID nos fluxos que exigem um pedido completo. As regras de ambiente, emissão e persistência fiscal permanecem no fluxo existente.

**Arquivos.**

- [20261210115037_batch_order_summary_children.sql](../../supabase/migrations/20261210115037_batch_order_summary_children.sql#L18), linhas 18 a 135, função `read_order_summaries` no Supabase.
- [README.md](README.md#referências-atuais), índice da documentação vigente.
- [Roadmap do Supabase](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--itens-pagamentos-e-entregas-dos-resumos-de-pedidos-em-lote-sce-394), registro SCE-394.

**Validação.** Amostras somente leitura de 15 e 100 IDs repetiram os mesmos tamanhos de resultado antes e depois. A redução de acessos no cache foi de cerca de 44% e 51%. A revisão estática confirmou os campos e a ordenação. O catálogo confirmou RLS, assinatura e permissões. A amostra não incluiu operações de entrega normalizadas. Nenhum cenário fiscal foi exercitado.

## Consultas de pedidos e conclusão automática

A conclusão agendada repetia a extração do JSON e a expressão de prazo para o mesmo pedido. A listagem padrão de vendas voltava ao JSON para avaliar cada campo. Na agenda, o classificador de montagem examinava itens mesmo quando o filtro não usava essa informação.

As funções reutilizam o objeto de agendamento e o prazo, reutilizam o JSON por pedido no caminho padrão da lista e classificam itens apenas para filtros que o exigem. Mantêm o horário e a elegibilidade das operações, a gravação versionada de estoque, as exclusões de teste e os snapshots fiscais. O worker fiscal já consulta a fila antes de disparar o HTTP e a cadência segue em dois minutos.

- A seleção e a reutilização do prazo estão nas linhas 23, 58 e 203. [Migration de conclusão automática](../../supabase/migrations/20261210133713_reuse_auto_fulfillment_schedule_values.sql#L23)
- A escolha do plano da página padrão está na linha 109. [Migration de listagem de vendas](../../supabase/migrations/20261210133723_reuse_order_list_payload_on_default_pages.sql#L109)
- As guardas da classificação por operação e de pedidos legados estão nas linhas 61, 95, 200, 229 e 258. [Migration da agenda](../../supabase/migrations/20261210133733_skip_unneeded_schedule_item_checks.sql#L61)
- O índice vigente remete a esta entrada e os registros SCE-396 a SCE-398 detalham medidas e reversão. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--cálculo-do-agendamento-na-conclusão-automática-de-pedidos-sce-396)

As três migrations foram verificadas no histórico e no catálogo remoto. Foram conferidos os planos das leituras, as páginas padrão de 15 IDs do ERP e do app, a busca seletiva e a execução normal do cron às 10h38 BRT. A comparação dos planos registrou cerca de 12% menos acessos a blocos no seletor do cron e 42% e 46% a menos nas duas listagens padrão. A validação foi somente leitura e não exercitou emissão fiscal, escrita deliberada de pedidos ou cenários de estoque.

## Contagem de montagens em uma passagem

O contador de montagens criava uma segunda cópia temporária dos pedidos para separar itens legados e itens ligados a operações de entrega. A consulta agora percorre a origem uma vez e mantém a ligação de cada item com a operação, os filtros, a ordem dos pedidos retornados e a exclusão de artefatos de teste.

- A alteração do fluxo de itens começa na linha 121. [Migration de contagem de montagens](../../supabase/migrations/20261210144521_avoid_second_assembly_source_materialization.sql#L121)
- O índice vigente aponta para esta entrada. O ciclo SCE-401 documenta os planos, a validação e a reversão. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--contagem-de-montagens-sem-duplicar-o-conjunto-intermediário-sce-401)

As comparações de leitura devolveram os mesmos resultados para a lista geral e interna do ERP e para a lista geral e de hoje no app. No ERP, as leituras e gravações de blocos temporários caíram de 483 para 236 em cada contador. O catálogo confirmou o corpo e as permissões da função e a aplicação da migration. A conferência do fluxo e do diff foi estática, com planos e leituras remotas. Nenhuma operação fiscal foi exercitada.

## Dados intermediários da agenda

O conjunto intermediário da lista de montagens guardava o JSON expandido dos pedidos e ultrapassava a memória de trabalho disponível. A consulta agora retém os campos grandes em suas colunas e reconstrói o objeto ao reutilizá-lo para os filtros e contadores. As exclusões de teste, os vínculos de itens, os filtros da agenda e o contrato da RPC são os mesmos.

- A projeção intermediária e a reconstrução começam nas linhas 49 e 103. [Migration de projeção da agenda](../../supabase/migrations/20261210154121_defer_schedule_candidate_json_expansion.sql#L49)
- O índice vigente aponta para esta entrada. O ciclo SCE-402 registra as amostras, a verificação remota e o rollback. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--pedidos-da-agenda-mantêm-o-json-na-forma-armazenada-até-a-montagem-da-resposta-sce-402)

O plano pareado do ERP registrou 237 blocos temporários lidos e gravados na versão anterior e zero na nova. A comparação de resultados coincidiu para a lista geral e interna de montagens, montagens do app, agenda e rota. A leitura após a aplicação confirmou a RPC e os contadores das duas plataformas. Nenhuma operação fiscal foi exercitada.

## Reutilização do JSON no seletor automático e nos resumos

O seletor da conclusão automática abria repetidamente o JSON do pedido ao conferir a exclusão de homologação, extrair o agendamento e procurar datas e métodos legados. A projeção dos resumos de pedidos fazia duas aberturas para montar os campos do pedido e de entrega. O PostgreSQL agora reaproveita o valor decodificado em cada uma dessas etapas.

- A seleção otimizada começa na linha 52. O laço da linha 243 continua a conferir versão e prazo antes da transação de estoques e preserva os snapshots usados pelo fluxo fiscal. [Migration](../../supabase/migrations/20261210174017_reuse_order_payloads_in_fulfillment_and_summaries.sql#L52)
- A montagem do resumo começa na linha 398 e produz a mesma resposta para o ERP e o app. [Projeção do resumo](../../supabase/migrations/20261210174017_reuse_order_payloads_in_fulfillment_and_summaries.sql#L398)
- A referência vigente está no índice fiscal. Os detalhes das comparações e da reversão são os ciclos SCE-405 e SCE-406. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--reaproveitar-o-json-na-seleção-de-conclusões-automáticas-sce-405)

Os planos em ordem inversa registraram 1.571 para 372 acertos de blocos no seletor e 1.092 para 774 no lote de 100 resumos. A seleção preservou os IDs, versões, prazos e ordenação. Os resumos completos coincidiram nas comparações de leitura. O catálogo confirmou as duas funções e suas permissões, e a RPC de resumos retornou 15 itens na ordem esperada. As verificações de equivalência foram somente leitura. A primeira execução programada após a migration registrou sucesso às 14h42 BRT.

## JSON reutilizado na filtragem da agenda

O primeiro filtro da agenda abria repetidamente o JSON do pedido para conferir exclusão, status, tipo e agendamento. A versão atual compartilha a decodificação entre esses predicados e mantém os dados armazenados em colunas separadas no conjunto intermediário. Os vínculos, prazos e exclusões continuam no mesmo caminho de leitura.

- A primeira avaliação reutiliza o JSON na linha 50. [Migration da agenda](../../supabase/migrations/20261210175210_reuse_decoded_order_data_in_schedule_filters.sql#L50)
- O índice vigente aponta para esta entrada. As amostras, permissões verificadas e reversão estão no ciclo SCE-407. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--reutilizar-o-json-na-filtragem-da-agenda-sce-407)

O plano pareado em ordem inversa passou de 4.407 para 3.131 acertos de blocos em cache na montagem do ERP. Os JSONs coincidiram nos recortes do ERP e do app. O catálogo confirmou o corpo instalado, ACL e RLS, e a leitura direta retornou os contadores nas duas plataformas.

## Contagem de rascunhos e classificação de montagens

A contagem de rascunhos percorria a tabela para verificar o status dos pedidos. A função usa agora as chaves distintas do índice de status para limitar a leitura e aplica os mesmos critérios de exclusão de artefatos de teste e de registros excluídos. Nos contadores de montagem, o tipo e a data eram recalculados por contador. A consulta atual classifica o item uma vez e reaproveita os dois valores.

- A seleção de candidatos a rascunho começa na linha 29. [Contagem de rascunhos](../../supabase/migrations/20261210194533_bound_draft_count_and_reuse_assembly_classification.sql#L29)
- A classificação reaproveitada está na linha 206. [Contadores de montagem](../../supabase/migrations/20261210194533_bound_draft_count_and_reuse_assembly_classification.sql#L206)
- O índice vigente referencia os planos, a validação e a reversão nos ciclos SCE-408 e SCE-409. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--contagem-de-rascunhos-pelo-índice-de-status-sce-408)

A consulta de rascunhos retornou os mesmos 25 elegíveis e passou de 236 para 126 acertos de blocos em cache. As respostas de montagens do ERP e do app coincidiram, e o trecho de contagem passou de 347,1 ms para 229,4 ms no plano em ordem inversa. O catálogo confirmou os corpos e permissões instalados. As verificações foram somente leitura.

## Seleção única de IDs da agenda

A agenda e as montagens solicitavam a lista completa de pedidos em várias páginas de transporte. O banco repetia a seleção e os contadores para cada página. O cliente compartilhado agora pede a seleção completa de IDs em um snapshot e carrega os resumos em lotes de até 100. Os filtros e a ordenação continuam aplicados no servidor. O cache offline do app segue usando os resultados da agenda.

- A opção de seleção completa está na linha 118. A assinatura paginada é preservada na linha 218. [Migration da agenda](../../supabase/migrations/20261210195834_select_unpaginated_order_schedule_ids_once.sql#L118)
- A primeira seleção e os lotes de detalhes passam pela função compartilhada. O caso existente da montagem passou a cobrir as duas assinaturas. [Consulta compartilhada](../../shared-utils/orders/orderScheduleServerQuery.ts) · [Caso de regressão](../../erp/src/pages/App/Logistics/services/assemblyOrderListService.test.ts)
- O índice vigente aponta para a revisão. O ciclo SCE-410 registra os planos, a publicação e a reversão. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--selecionar-os-ids-da-agenda-uma-vez-por-carregamento-sce-410)

As comparações somente leitura retornaram os mesmos IDs, a mesma ordenação e os mesmos contadores. No recorte de 219 pedidos, a seleção passou de 8.700 para 3.124 acertos de blocos em cache. O Supabase retornou 320 IDs em uma chamada na lista completa do ERP e preservou a página de 100 na assinatura original. Passaram a revisão estática, a checagem TypeScript do módulo e `git diff --check`.

## Verificação de marcadores de teste na listagem

A seleção de pedidos e a contagem de rascunhos copiavam o JSON do pedido para um novo objeto antes de verificar se ele era de teste. Agora usam os campos e o JSON diretamente, com o mesmo leitor de metadados, marcadores legados e expressão de identificação. Os demais chamadores continuam na assinatura original.

- O predicado recebe os campos direto na linha 51. A lista e o sino usam esse caminho nas linhas 213 e 369. [Migration](../../supabase/migrations/20261210210108_read_order_test_markers_without_rebuilding_order_json.sql#L51)
- O índice vigente aponta para esta revisão. Os planos, a validação e a reversão estão no ciclo SCE-411. [Índice fiscal](README.md#referências-atuais) · [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--conferir-os-marcadores-de-teste-nos-dados-do-pedido-sce-411)

Nos 540 pedidos comparados, as duas assinaturas marcaram os mesmos 121 registros de teste. As páginas, contagens, ordenação e valores totais coincidiram nas leituras do ERP e do app. O catálogo confirmou as definições e permissões instaladas. A validação foi de leitura.

## Reaproveitamento dos dados no painel e na conclusão automática

O painel reconstruía o JSON do pedido para excluir registros de teste e voltava a ler os dados ao montar os totais. A conclusão automática copiava o agendamento para um objeto JSON quando a venda não tinha uma lista de agendamentos.

- O painel usa o JSON decodificado para os marcadores de teste na linha 75. O seletor usa o agendamento original a partir da linha 299, reaproveita o prazo na linha 374 e verifica a versão antes de atualizar na linha 420. [Migration](../../supabase/migrations/20261210215417_reuse_dashboard_payloads_and_fulfillment_schedule.sql#L75)
- O seletor aplica a mesma exclusão de homologação antes de calcular o prazo. O laço aplica às vendas, assistências e coletas a proteção de versão e a transação de estoque já usadas pelo ERP e pelo app.
- O índice de vigência referencia este registro. Os ciclos SCE-413 e SCE-414 registram a medição e o procedimento de reversão. [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--carregar-os-dados-do-pedido-uma-vez-no-painel-de-vendas-sce-413)

As versões devolveram o mesmo JSON do painel em três períodos e os mesmos candidatos, prazos e ordem nas três leituras do seletor. O catálogo confirmou as definições e permissões instaladas. A primeira execução natural do cron após a mudança terminou com sucesso.
