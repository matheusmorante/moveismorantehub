# Histórico de correções fiscais — 15/12/2026

## Mapa de vendas no Dashboard

### Problema e causa

A consulta do mapa do Dashboard transferia o conteúdo inteiro de `orders.order_data` para até 50 pedidos. O mapa utiliza o endereço, as coordenadas, o tipo, o status e o total. O snapshot também contém itens, pagamentos e detalhes completos de entrega. Em uma comparação de leitura no Supabase operacional, a resposta anterior com 50 pedidos ocupou 344.485 bytes de JSON.

A consulta dos indicadores era limitada a 15 segundos na interface, mas o limite não interrompia a requisição subjacente. A consulta do mapa também não recebia o sinal de cancelamento do React Query nem tinha prazo próprio.

### Solução

O ERP seleciona do snapshot os campos usados pelo mapa, o valor dos itens e as informações necessárias à identificação dos pedidos de teste atuais e legados. Os filtros do servidor, a ordenação, o limite e a exclusão de testes continuam iguais. O mapa recebe somente as coordenadas necessárias do objeto de entrega. Os pedidos atuais que não informam coordenadas continuam usando a localização por endereço.

O serviço do mapa recebe o sinal de cancelamento e limita a leitura a 15 segundos. A RPC de indicadores conserva o prazo e a mensagem anteriores, interrompendo a requisição se o prazo for ultrapassado. A aplicação continua atualizando o painel após mudanças em pedidos e itens, reconexão ou atualização manual.

O aplicativo nativo tem um cabeçalho próprio de navegação e não possui a consulta ou o mapa alterados. Não houve mudança de regras fiscais, dados operacionais, permissões, schema ou transmissão à SEFAZ.

### Arquivos e linhas

- [Consulta de pedidos do Dashboard](../../erp/src/pages/utils/orderSyncQueries/dashboardOrdersQueries.ts#L62), linhas 2 e 62–149, contém a projeção, a reconstrução dos marcadores de teste, o cancelamento e o mapeamento.
- [Consulta de indicadores](../../erp/src/pages/App/Dashboard/dashboardMetrics.ts#L54), linhas 3 e 54–69, preserva o prazo e cancela a requisição quando ele vence.
- [Hook das consultas do Dashboard](../../erp/src/pages/App/Dashboard/hooks/useDashboardQueries.ts#L43), linha 43, encaminha o sinal de cancelamento ao mapa.
- [Testes das consultas de pedidos](../../erp/src/pages/utils/__tests__/orderSyncQueries.test.ts#L59), linhas 59–128, verificam a projeção, os marcadores legados e o prazo da leitura.
- [Testes dos indicadores](../../erp/src/pages/App/Dashboard/dashboardMetrics.test.ts#L23), linhas 23–51, verificam cancelamento e limite.
- [Testes do hook](../../erp/src/pages/App/Dashboard/hooks/useDashboardQueries.test.tsx#L82), linha 82, verificam a passagem do sinal ao mapa.
- [Comparação remota somente leitura](../../erp/src/pages/utils/__tests__/dashboardGeoMap.remote.test.ts#L1), linhas 1–71, compara os campos do contrato anterior com os da nova consulta sem registrar os dados dos pedidos.
- [Índice fiscal](README.md#referências-atuais) e [auditoria SCE-450](../auditorias/roadmap-otimizacao-consumo-supabase.md#15122026--reduzir-a-leitura-do-mapa-do-dashboard-sce-450) registram a revisão.

### Validação e limites

Passaram 27 testes locais em três arquivos do Dashboard e de consultas, incluindo os cenários de marcadores de teste e cancelamento. Em uma leitura autenticada de 50 pedidos no Supabase, a comparação preservou a ordem, os pedidos e os campos usados pelo mapa. O JSON da nova resposta ocupou 69.253 bytes, redução de 79,9% na amostra. A medição não inclui cabeçalhos ou compressão e não é uma medida oficial de cobrança.

O teste remoto foi somente de leitura e não criou dados de teste. Não foi feito teste de ponta a ponta no navegador. O consumo de CPU, RAM, leituras físicas e arquivos temporários após o uso não foi medido. A economia depende da frequência de uso do mapa e do conteúdo dos pedidos.

Uma verificação restrita de TypeScript informou 15 diagnósticos. Um está em um trecho não modificado de `fetchAllOrdersForDashboard` no mesmo arquivo. Os demais estão em dependências da consulta. Não houve diagnóstico nas linhas alteradas nesta revisão.

Para reverter, restaurar a projeção integral `order_data` e os caminhos anteriores de cancelamento em `fetchGeoMapOrders`, `useDashboardQueries` e `fetchDashboardMetrics`. A alteração não depende de migration ou atualização OTA.

## Filtro de eventos da Agenda

### Problema e causa

No aplicativo, o filtro **Eventos** exibia os eventos do calendário, mas também consultava pedidos e mantinha assinaturas de alterações e de sincronizações de pedidos. Uma leitura autenticada no Supabase operacional confirmou que a RPC de pedidos, com o escopo `agenda` e o filtro `events`, retorna IDs vazios, total zero e contadores vazios. Essas consultas e assinaturas não acrescentavam pedidos à tela nesse filtro.

### Solução

O aplicativo deixa de consultar pedidos, ler seus caches e registrar as duas assinaturas de pedidos enquanto o filtro de eventos estiver ativo. Ao retornar a outro filtro, o carregamento e as assinaturas normais são retomados. Respostas de pedidos canceladas ou substituídas não são usadas para atualizar os resumos depois da troca de filtro.

Eventos são lidos do cache quando o aparelho está offline e atualizados ao mudar o estado da conexão. Na reconexão, a leitura inclui eventos locais pendentes sem iniciar uma segunda sincronização; a fila existente continua responsável por sincronizá-los. Uma leitura remota cancelada ou com mais de dez segundos é interrompida e, em caso de falha ou prazo, a consulta usa o cache. O carregamento da tela tem limite de 15 segundos e preserva os eventos já exibidos. Uma sincronização de escrita já iniciada não é interrompida pelo limite da leitura. A tela informa quando exibe eventos salvos no aparelho.

A Agenda de eventos é própria do aplicativo. O cronograma de logística do ERP usa o escopo `erp_schedule` para entregas, retiradas e assistências e não tem o filtro de eventos alterado. Não houve migration, alteração de dados operacionais, permissões, regras fiscais ou transmissão à SEFAZ.

### Arquivos e linhas

- [Carregamento da Agenda](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.ts#L26), linhas 26, 35–41, 64, 72, 74, 93, 98–100, 105–107 e 109, dispensa pedidos e suas assinaturas no filtro e protege as etapas após cancelamento.
- [Estado e atualização dos eventos](../../mobile/src/features/schedule/hooks/useAgendaData.ts#L13), linhas 1, 7–8 e 13–74, controla carregamento, reconexão, limite e cancelamento.
- [Leitura de eventos](../../mobile/src/services/logistics/scheduleEventsService.ts#L117), linhas 4 e 117–154, evita leitura remota offline e trata prazo, cancelamento e eventos pendentes.
- [Tela da Agenda](../../mobile/src/features/schedule/screens/AgendaScreen.tsx#L204), linhas 204–208, identifica os eventos locais quando não há conexão.
- [Testes do carregamento de pedidos](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.test.tsx#L94), linhas 56–57 e 94–146, cobrem o filtro, a retomada dos demais filtros e o cancelamento.
- [Testes da tela da Agenda](../../mobile/src/features/schedule/screens/AgendaScreen.test.tsx#L98), linhas 10–11, 21, 41–53, 78–79, 94, 98–146 e 183–188, cobrem atualização, prazo e reconexão.
- [Testes da leitura de eventos](../../mobile/src/services/logistics/scheduleEventsService.test.ts#L1), linhas 1–108, cobrem cache offline, prazo, cancelamento, leitura remota e pendências na reconexão.
- [Verificação remota somente leitura](../../erp/src/pages/utils/__tests__/agendaEventsScope.remote.test.ts#L1), linhas 1–31, confirma o resultado da RPC com o operador autorizado.
- [Índice fiscal](README.md#referências-atuais) e [auditoria SCE-451](../auditorias/roadmap-otimizacao-consumo-supabase.md#15122026--evitar-consultas-de-pedidos-no-filtro-eventos-sce-451) registram a revisão.

### Validação e limites

Passaram 18 testes Vitest em três arquivos do aplicativo e o cenário existente de criação e sincronização de eventos offline em [offlineSyncAndModules.test.ts](../../mobile/src/services/offline/__tests__/offlineSyncAndModules.test.ts#L583). Também passou uma verificação autenticada somente leitura da RPC no Supabase. Não houve teste no aplicativo Android físico. Uma verificação restrita de TypeScript retornou 43 diagnósticos em dependências não alteradas e nenhum nos quatro arquivos de implementação modificados.

A economia depende da frequência de uso do filtro e da quantidade de atualizações de pedidos. Ainda não foram medidas as diferenças de CPU, memória, disco ou transferência após a implantação. Após solicitação explícita, a atualização OTA foi publicada no canal `production` para Android, runtime `1.6.2`, grupo [`6ded4617-ebad-4caf-8277-1da6b590989f`](https://expo.dev/accounts/morante/projects/mobile/updates/6ded4617-ebad-4caf-8277-1da6b590989f), a partir do commit local `bf2c4af245899d20cba683f44c0a2a9723923d8c`. O Expo confirmou o grupo como atual no canal. O commit está em uma branch local isolada e não foi enviado à `main`.

Na primeira tentativa, a entrada do Expo seguiu a junction de dependências até a cópia principal e a compilação falhou antes da publicação em um arquivo de estoque em edição. A entrada foi isolada sem alterar a cópia principal. A nova exportação Android passou, e o mapa do pacote confirmou a presença da otimização e a ausência do módulo de estoque que provocou a falha. Os 19 testes locais foram repetidos na cópia isolada. Para reverter o comportamento, restaurar os caminhos anteriores de carregamento, assinaturas e atualização de eventos nos arquivos relacionados acima e publicar uma versão apropriada.
