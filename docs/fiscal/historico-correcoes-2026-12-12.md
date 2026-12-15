# Histórico fiscal de 12/12/2026

## Prazos da conclusão automática

O seletor da conclusão automática repetia a verificação de pendências e o cálculo da validade dos prazos. Uma operação de venda pendente ou sem data já gera prazo nulo. O cron passou a verificar todos os prazos com `bool_and` e a selecionar o último com `max`. A lista implícita usa a data do pedido quando a venda não tem agendamentos próprios.

- Na migration, a função começa na linha 16. O seletor calcula o último prazo na linha 119, identifica pendências na linha 122 e reutiliza o agendamento e a data nas linhas 136 e 152. A guarda da linha 194 exige prazo em todas as operações de venda. As linhas 198 a 201 encaminham cada tipo de pedido ao cálculo correspondente. O laço de processamento a partir da linha 242 coincide com a definição anterior. [Migration operacional](../../supabase/migrations/20261212114534_reuse_fulfillment_operation_dates_and_validity.sql#L16)
- As leituras de sete cenários compararam os mesmos candidatos, datas de atualização, ordem e prazos. A conferência histórica encontrou 13 assistências e zero devoluções elegíveis. A regra de devolução foi conferida no código. Após a aplicação, os 17 candidatos do horizonte de 30 dias coincidiram e a rodada programada das 08h46 BRT concluiu com sucesso. O catálogo confirmou a função restrita a `postgres` e a cadência de dois minutos. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--conferir-os-temporários-e-reaproveitar-prazos-da-conclusão-automática-sce-435)

## Marcadores de teste na lista de pedidos

O verificador da listagem e do sino do ERP repetia a expressão regular em valores do JSON idênticos ao ID, número ou nome do cliente já cobertos pelas colunas. A [migration](../../supabase/migrations/20261212115640_skip_repeated_order_marker_text_matches.sql#L15) preserva a verificação dos marcadores e dos campos legados divergentes. As linhas 43 a 46 e 50 eliminam comparações repetidas. A assinatura de um argumento continua igual.

As leituras sob `authenticated` confirmaram a classificação dos 1.430 pedidos, incluindo os 121 com marcador. As duas primeiras páginas de vendas no ERP e no app, a Lixeira, os rascunhos, as devoluções e as assistências mantiveram os mesmos resultados. O sino continuou com 25 rascunhos. A validação foi feita por leitura no banco e revisão dos chamadores. [Planos e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--evitar-verificações-repetidas-nos-textos-de-pedidos-sce-436)

## Itens da Agenda e datas da Rota

O filtro de pedidos enviava as duas listas de itens ao leitor mesmo quando a lista interna tinha prioridade. A contagem da Rota mantinha outra cópia dos pedidos e dos agendamentos para separar registros atuais e legados. Em uma consulta ampla, a segunda cópia levou o plano a escrever e reler 234 blocos temporários.

A [migration](../../supabase/migrations/20261212120303_avoid_duplicate_schedule_items_and_stream_route_dates.sql#L28) atualizou a assinatura de cinco argumentos de `list_order_schedule_ids`. As linhas 51, 62 a 69, 82 e 123 a 134 mantêm os itens externos apenas quando falta o array interno, preservando dados legados e a diferença entre ausência e lista vazia. As linhas 196 a 220 calculam as datas em uma passagem. Os leitores de marcadores fiscais, as datas de referência e os filtros de exclusão continuam iguais.

Foram conferidos os leitores de itens e de artefatos e os chamadores do ERP e do app. Os 1.267 objetos reconstruídos coincidiram. A consulta ampla limitada a 1.000 entradas passou a registrar zero blocos temporários. Os dez cenários nos seis escopos mantiveram os mesmos IDs, ordem, totais e contadores antes e depois da aplicação. A validação foi por leituras e revisão estática. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--reduzir-o-json-da-agenda-e-os-temporários-da-rota-sce-437)

## Distâncias vazias no Dashboard

A conversão de distância executava a expressão regular mesmo quando não havia texto. A [migration](../../supabase/migrations/20261212122855_skip_empty_dashboard_distance_parsing.sql#L24) mantém a mesma função e substitui a entrada vazia por nulo na linha 88. As funções de substituição e de expressão regular retornam nulo para entrada nula, e o resultado continua em zero. Valores preenchidos mantêm a collation e a conversão anteriores.

A leitura comparou os resultados em 1.432 pedidos e não encontrou diferenças. A agregação interna devolveu o mesmo JSON no mês, no ano e em um período futuro. A comparação usou o mesmo consolidado vazio nas duas versões e foi executada como `postgres`. A RPC completa com identidade de operador e a interface não foram exercitadas. As permissões, a configuração e a RLS foram conferidas no catálogo. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--evitar-conversão-de-distâncias-vazias-no-dashboard-sce-438)

## Busca vazia nos contadores de montagens

Os contadores de montagem construíam o texto de busca de cada item mesmo quando o filtro era nulo ou vazio e o comparador já retornava verdadeiro. A [migration operacional](../../supabase/migrations/20261212150410_skip_empty_assembly_counter_search.sql#L30) mantém a mesma função e dispensa a construção e a comparação apenas nesses dois casos, nas linhas 195 a 200. A busca preenchida continua pela expressão anterior. A consulta compartilhada atende os caminhos existentes do ERP e do app, sem alterar os pedidos, o cache offline ou os marcadores fiscais.

A comparação de leitura em 85 casos, incluindo valores nulos, vazios, acentuados e com mais de uma palavra, não apresentou diferenças. Em uma etapa isolada limitada a 20 pedidos e 17 itens, os planos passaram de 303 para 91 acessos a blocos em cache, sem blocos compartilhados lidos fora do cache ou temporários escritos. A RPC completa e as interfaces não foram exercitadas nesta rodada, pois o saldo de I/O informado estava em 7% e não havia permissão para estabelecer um limite temporário de escrita na sessão. O catálogo confirmou o corpo instalado, proprietário, permissões, modo invocador e RLS. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--dispensar-a-busca-vazia-nos-contadores-de-montagens-sce-440)

## Data sem filtro na Agenda

A seleção de pedidos legados calculava a data operacional mesmo quando a Agenda não usava um filtro de data. A [migration](../../supabase/migrations/20261212131944_skip_unneeded_legacy_agenda_dates.sql#L24) limita esse cálculo nas linhas 72 a 79. Início, fim e os filtros de hoje, amanhã e próximos dias preservam o cálculo. Cronograma, Logística, Rota e Montagens continuam no caminho anterior.

A revisão comparou a lógica em 616 combinações de pedidos e filtros. Seis chamadas de leitura mantiveram o mesmo JSON antes e depois da instalação, inclusive com filtros de data. As consultas do ERP e da Rota do app também responderam, e o catálogo confirmou permissões, configuração e RLS. A validação foi por leitura e plano no banco, sem prova da interface. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--dispensar-datas-sem-filtro-na-agenda-sce-439)
