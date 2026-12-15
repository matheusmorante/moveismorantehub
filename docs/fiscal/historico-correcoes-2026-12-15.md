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
