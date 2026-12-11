# Histórico fiscal de 11/12/2026

## Contagens da sincronização de NCM

A aplicação da sincronização contava códigos incluídos, inativados e alterados antes de percorrer os mesmos registros para gravar os respectivos eventos de auditoria. A função passou a usar a quantidade de linhas gravadas em cada inserção para montar o resumo fiscal da sincronização.

- A definição começa na linha 56. As contagens são obtidas nas linhas 90, 98 e 118. [Migration](../../supabase/migrations/20261211132100_read_notification_payloads_and_reuse_ncm_audit_counts.sql#L56)
- A rotina aplica a confirmação de acesso, a validade da prévia, o volume mínimo da fonte e a vigência dos códigos antes de completar a importação. [Índice fiscal](README.md#referências-atuais)

As três contagens antigas usavam os mesmos predicados dos eventos. O plano de leitura comparou os 10.516 códigos da última execução e o histórico confirmou que os contadores coincidiram com os eventos em quatro execuções com alterações. O catálogo confirmou a definição instalada, as permissões e a agenda ativa. A próxima rodada do cron usará a definição instalada. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--reaproveitar-as-contagens-da-auditoria-na-sincronização-ncm-sce-417)

## Leitura dos marcadores de teste nos pedidos

A listagem do ERP e do app e o sino do ERP checavam metadados de teste em cada pedido e montavam a lista dos textos antes de procurar o marcador. A checagem passou a usar o leitor de metadados quando há estruturas elegíveis e a comparar os textos diretamente.

- A função começa na linha 23. O filtro que precede a leitura de metadados começa na linha 33, e a comparação textual começa na linha 32. [Migration](../../supabase/migrations/20261211133722_skip_unneeded_order_artifact_reads.sql#L23)
- A comparação constatou os mesmos 72 pedidos marcados entre 1.200, inclusive ao ler a função instalada. As listagens de ERP e app coincidiram nos 15 IDs, no total e nas somas. O sino devolveu os mesmos 25 rascunhos. O catálogo confirmou as permissões.

As medições e a reversão estão no ciclo SCE-418, com provas de leitura no banco operacional. [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--ler-metadados-de-teste-sob-demanda-na-listagem-sce-418)

## Consultas dos seletores de produto e da busca de pedidos

O seletor de produto do ERP, usado também em entradas, solicitava elegibilidade da lixeira por padrão. A consulta analisava referências de exclusão sem que os seletores as utilizassem. Os seletores de composição e estoque do aplicativo também expediam checagens ou contagens que seus consumidores descartavam.

- O padrão do seletor ERP mudou na linha 95. A opção de elegibilidade segue disponível para os consumidores que precisam dela. [ProductAutocomplete](../../erp/src/components/selectors/ProductAutocomplete.tsx#L95)
- O app dispensa dados da lixeira e o total exato nas buscas de composição na linha 38, recebimento na linha 127 e movimentações na linha 239. [Composição](../../mobile/src/features/compositions/hooks/useCompositionProductSearch.ts#L38) · [Estoque](../../mobile/src/services/stock/inventory/inventoryScopeService.ts#L127)
- O filtro compartilhado de pedidos repetia a mesma normalização para cada termo. A migration do projeto operacional define a função na linha 18 e reutiliza a normalização na linha 32. [Migration](../../supabase/migrations/20261211140755_reuse_normalized_order_search_candidate.sql#L18)

A revisão de código verificou os consumidores dos seletores e da lixeira. A comparação de leitura do filtro de pedidos encontrou zero diferenças em 1.800 casos, e três páginas do ERP e do app devolveram as mesmas respostas antes e depois da migration. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--dispensar-elegibilidade-da-lixeira-nos-seletores-de-produto-sce-420)

## Checagem dos marcadores de homologação na conclusão automática

O seletor da rotina recorrente chamava a checagem técnica para pedidos agendados. O pedido de homologação técnica passa pelo verificador legado quando é rascunho e está excluído. A outra checagem executa seus predicados quando o JSON traz `is_test` igual a `true`.

- A função começa na linha 18. A guarda técnica está na linha 27, e a guarda do marcador está na linha 32. [Migration](../../supabase/migrations/20261211141432_short_circuit_order_homologation_checks.sql#L18)
- A função instalada preservou as classificações em 1.200 pedidos existentes e 720 combinações somente leitura. A seleção do cron teve os mesmos 23 candidatos e respectivos prazos. O catálogo confirmou a assinatura, os atributos e as permissões. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--checar-marcadores-de-homologação-sob-demanda-na-conclusão-automática-sce-422)

## Artefatos de teste na conclusão automática

A conclusão automática tentava processar três pedidos antigos marcados como artefatos de teste. O verificador específico de homologação não os classificava. Em 12 minutos, o cron registrou 18 falhas internas. O gatilho de proteção exige identidade de operador para gravar esses artefatos, e a tarefa agendada roda sem essa identidade.

- A execução verifica a identidade na linha 242. A seleção consulta o marcador canônico nas linhas 447 a 456 quando o prazo já venceu e a execução não tem operador autenticado. A chamada de atualização continua na linha 477, após as conferências de versão e status. [Migration operacional](../../supabase/migrations/20261211201959_avoid_unused_dashboard_work_and_fixture_retries.sql#L233)
- A leitura comparada confirmou a exclusão dos três artefatos atuais, a preservação dos 21 candidatos operacionais no horizonte de 30 dias e a mesma seleção quando há identidade de operador. O catálogo confirmou definição, cadência e permissões. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--evitar-tentativas-da-conclusão-automática-em-artefatos-sem-operador-sce-430)
- As rodadas naturais das 17h22 e 17h24 BRT terminaram com sucesso. Na leitura das 17h24 BRT, o seletor instalado em contexto sem operador encontrou zero candidatos vencidos.

## Fuso e ranking do Dashboard

A consulta dos indicadores fazia uma varredura do catálogo de fusos mesmo para São Paulo e montava o JSON do ranking antes de aplicar o limite. A validação de São Paulo passa direto após a precondição de catálogo, e as listas de quantidade, receita e lucro limitam os resultados antes da montagem do JSON.

- A validação começa na linha 65 e a seleção dos itens do ranking começa na linha 192. As regras de elegibilidade, exclusão de artefatos, agregação e ordenação seguem as expressões vigentes. [Migration operacional](../../supabase/migrations/20261211201959_avoid_unused_dashboard_work_and_fixture_retries.sql#L41)
- O JSON devolvido coincidiu nos recortes mensal, anual e sem vendas. A validação de nove fusos e casos inválidos devolveu as mesmas decisões. O catálogo confirmou a assinatura e os atributos de segurança. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--reduzir-a-validação-de-fuso-e-o-json-do-ranking-do-dashboard-sce-429)

## Seleção da Agenda antes de abrir o JSON

A seleção de pedidos da Agenda decodificava o JSON antes de descartar pedidos cujo status já permitia excluí-los. O plano observado abria 1.342 JSONs para selecionar 58 pedidos. O mesmo caminho lia as configurações de manuseio em escopos que dispensavam a consulta e repetia o filtro de rota em pedidos legados sem agendamentos.

- A função começa na linha 25. A leitura de configurações passa pela condição da linha 36, os filtros de status e tipo começam na linha 80 e a seleção da rota reaproveita os candidatos legados na linha 205. Os valores legados com status vazio na coluna continuam a ser classificados pelo JSON. [Migration operacional](../../supabase/migrations/20261211203727_prune_schedule_candidates_before_payload_decode.sql#L25)
- As leituras com o papel `authenticated` compararam 15 respostas do ERP e do app e 1.680 combinações de status. A função instalada devolveu o mesmo conteúdo na Agenda geral e de montagens, com 107 JSONs abertos no plano da Agenda geral. O catálogo confirmou as duas assinaturas, a execução como invocador e as permissões. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--filtrar-a-agenda-antes-de-abrir-o-json-do-pedido-sce-431)

## Conversão da data de entrega no Dashboard

A consulta de indicadores calculava a data de entrega para pedidos concluídos. A data convertida é usada por três contadores cujo filtro exige pedido agendado, por isso a conversão passou a executar somente para esse status.

- A definição da função começa na linha 20, a condição está na linha 122 e os contadores que leem a data estão nas linhas 200, 201 e 206. A chamada que trata datas legadas na linha 123 conserva o tratamento existente. [Migration operacional](../../supabase/migrations/20261211205737_skip_unused_dashboard_schedule_dates.sql#L20)
- A leitura comparada devolveu o mesmo JSON nos recortes anual, mensal, semanal em UTC e futuro sem vendas. No anual, o plano passou de 1.193 para 22 conversões. O catálogo confirmou a definição, a assinatura, o modo de segurança e as permissões. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--converter-a-data-de-entrega-só-para-pedidos-agendados-no-dashboard-sce-432)

## Seleção da página inicial de vendas

A consulta de vendas decodificava os dados do pedido antes de verificar a exclusão e o tipo. As colunas já permitiam descartar 146 pedidos na amostra. A consulta aplica esses filtros antes de abrir o JSON e usa a leitura completa quando o registro legado precisa dela.

- A função começa na linha 16. A guarda de exclusão está na linha 111, e a distinção entre os tipos de venda do ERP e do app está na linha 113. [Migration operacional](../../supabase/migrations/20261211211759_prune_default_order_list_payloads.sql#L16)
- A comparação de leitura confirmou os mesmos IDs, ordem e totais em nove cenários e a mesma elegibilidade em 3.780 combinações. A função instalada devolveu os mesmos cinco resultados comparados depois da aplicação, e o catálogo confirmou as permissões. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--descartar-pedidos-antes-de-abrir-o-json-na-lista-inicial-de-vendas-sce-433)

## Ordenação dos resumos de pedidos

A consulta da lista de pedidos e da Agenda ordenava os resumos depois de montar o JSON. Isso mantinha na memória de ordenação todo o conteúdo da resposta. O banco passou a ordenar os campos antes da montagem e só usa o array de itens do pedido quando precisa recuperar os itens legados.

- A definição começa na linha 16. A seleção ordenada começa na linha 67, o uso do array legado depende da linha 79 e a montagem do JSON começa na linha 89. A ordem final é definida na linha 157. [Migration operacional](../../supabase/migrations/20261211212836_sort_compact_order_summaries_before_json.sql#L16)
- Os planos de 15 e 100 pedidos usaram menos memória na ordenação. As dez comparações somente leitura coincidiram antes e depois da instalação, incluindo os pedidos com múltiplos pagamentos e os pedidos sem itens normalizados. A amostra com operações de entrega persistidas retornou vazia. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--ordenar-os-pedidos-antes-de-montar-o-json-dos-resumos-sce-434)
