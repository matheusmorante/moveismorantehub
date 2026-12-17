# Histórico fiscal de 17/12/2026

## NF de saída no menu Vendas sem tópicos

### Problema identificado

Na navegação do ERP, o atalho **NF de saída** (`/fiscal-documents`) estava na seção **Fiscal** do menu **Estoque**, e o usuário solicitou movê-lo para o menu **Vendas**, removendo o tópico **Operação** e exibindo todos os submenus de **Vendas** diretamente sem tópicos, inclusive **NF de saída**.

### Causa raiz técnica

A alteração anterior de 13/12/2026 havia transferido `/fiscal-documents` para `StockNavMenu`, `DesktopNav` (mapeamento de rota e visibilidade do menu `stock`), `mobileNavMenuItems` e `MobileNav`. Além disso, em versões anteriores, o menu **Vendas** agrupava itens sob o tópico **Operação** em vez de listar os submenus diretamente.

### Arquivos alterados e pontos de código

- `erp/src/components/layout/nav/menus/SalesNavMenu.tsx:14–71` — mantém todos os submenus de **Vendas** (`Pedidos de venda`, `Orçamentos`, `Assistências`, `Devoluções`) sem `DropdownGroup` (`Operação` ou `Fiscal`) e adiciona `NF de saída` (`/fiscal-documents`, protegido por `canViewFiscalOutbound`) diretamente na lista.
- `erp/src/components/layout/nav/menus/StockNavMenu.tsx:21, 71–80` — remove `NF de saída` da seção `Fiscal` do menu **Estoque** e restringe `hasFiscal` a `canViewInboundFiscal` (`NF de entrada`).
- `erp/src/components/layout/DesktopNav.tsx:42–50, 175–189` — mapeia `/fiscal-documents` para o menu ativo `salesOrder`, remove `canViewFiscalOutbound` da visibilidade do menu **Estoque** e adiciona `canViewFiscalOutbound` à visibilidade do menu **Vendas**.
- `erp/src/components/layout/mobileNavMenuItems.ts:81–88, 151–188` — move o link `NF de saída` da seção `FISCAL` de **Estoque** para a lista direta (sem `{ type: 'header' }`) de **Vendas** no drawer mobile do ERP.
- `erp/src/components/layout/MobileNav.tsx:108–113, 226` — ajusta a visibilidade de `stock`, da seção `FISCAL` de `stock` e de `salesOrder` para associar `canViewFiscalOutbound` exclusivamente a **Vendas**.
- `erp/src/components/layout/__tests__/DesktopNav.test.tsx:49–72, 124–138` — cobre exibição direta de todos os itens de **Vendas** (incluindo `NF de saída`) sem tópicos `Operação`/`Fiscal`, ativação de `salesOrder` na rota `/fiscal-documents` e ausência de `NF de saída` no menu **Estoque**.
- `erp/src/components/layout/__tests__/MobileNav.test.tsx:43–46, 95–107` — cobre exibição direta de `NF de saída` em **Vendas** sem tópicos `OPERAÇÃO`/`FISCAL` e ausência de `NF de saída` no menu **Estoque**.
- `docs/fiscal/README.md:9` — referência atual adicionada no topo do índice.

### Solução implementada

- **NF de saída** passa a ser exibida dentro do menu **Vendas**, tanto na sidebar desktop quanto no drawer mobile do ERP, junto aos demais submenus de vendas e sem nenhum cabeçalho de tópico (`Operação` ou `Fiscal`).
- A permissão `viewFiscal`, a rota `/fiscal-documents`, o fluxo fiscal e a proibição de CC-e (`FISCAL-016`) permanecem inalterados.
- **Paridade mobile (`mobile/src`):** o aplicativo nativo (`NativeOrdersScreen.tsx` e `nativeStockScreen.types.ts`) já lista os módulos de **Vendas** sem tópicos e não possui tela/módulo nativo de **NF de saída**; nenhuma tela nativa nova foi criada.
- **Guia Prático do Estoque:** conferência em `docs/estoque/guia-pratico/gerar_guia.py` confirmou ausência de menção a `NF de saída`, sem impacto operacional para o estoquista.

### Testes e validações

- `npx vitest run src/components/layout/__tests__/DesktopNav.test.tsx src/components/layout/__tests__/MobileNav.test.tsx src/components/layout/hooks/__tests__/useDesktopNavPermissions.test.ts` (em `erp/`): **3 arquivos, 15 testes aprovados**.
- `git diff --check -- erp/src/components/layout/`: sem erros de formatação ou whitespace.
- Limites: validação via testes unitários com `happy-dom` e inspeção estática; não houve validação visual em navegador nem alterações de banco, XML ou transmissão SEFAZ.

## Janela de agendamento único na logística

A consulta da Agenda do ERP e dos cronogramas reconstruía o JSON inteiro de pedidos com uma única operação datada fora do período. A data normalizada do pedido não basta para decidir o período de uma operação. O caminho anterior passava o documento a `order_schedule_matches_trusted` até nos casos em que `order_schedule_appointment_matches` o eliminaria pela data da operação.

A [migration 20261217123707](../../supabase/migrations/20261217123707_prefilter_single_appointment_schedule_window.sql) altera exclusivamente a leitura de IDs de pedidos. As linhas 1–26 conferem as definições de origem, 28–41 preservam o contrato da RPC, 51–56 definem os limites, 141–148 identificam o agendamento único e 168–177 descartam apenas datas ISO fora do intervalo, sem pendência nem alternativas. Pedidos com várias operações, datas legadas e casos incertos seguem o processamento completo. O calendário móvel por tipo de evento continua fora desse filtro. A alteração não grava pedidos nem toca em documentos fiscais.

Os planos de leitura com 160 pedidos recentes no Supabase operacional selecionaram 26 linhas em cada versão. Os documentos submetidos à avaliação completa passaram de 158 a 38. O catálogo confirmou o mesmo corpo revisado na versão aplicada, RLS nas tabelas e execução com as permissões do chamador. [SCE-471](../auditorias/roadmap-otimizacao-consumo-supabase.md#17122026--data-de-agendamento-único-na-logística-sce-471) registra os chamadores no ERP e no aplicativo, o custo, os limites da amostra e a reversão. Não foram executadas suítes nem testes de interface.

## Resumos e conclusão automática de pedidos

Em 17/12 o plano de leitura mostrou que `read_order_summaries` expandia `order_data` na seleção compartilhada antes de duas ordenações. A automação de conclusão calculava prazos mesmo para pedidos de teste que seriam descartados pelo filtro final quando não havia operador autenticado.

A [migration 20261217125311](../../supabase/migrations/20261217125311_defer_order_summary_json_and_skip_marked_fulfillment.sql) foi aplicada no projeto operacional. As linhas 1–29 conferem as definições anteriores e os auxiliares de homologação e de teste. As linhas 31–180 mantêm o documento no formato armazenado até o fim da ordenação e o expandem uma vez por linha na projeção. A linha 66 preserva `originalTotalValue` com a coluna `original_total_value` usada no banco. A versão local anterior de 16/12 referenciava o preço unitário nesse campo. A seleção de itens legados, a remoção de campos fiscais do resumo e a ordem dos IDs foram mantidas.

A segunda função, nas linhas 182–469, antecipa só o descarte de `is_test` ou `isTest` com texto extraído igual a `true` em execução sem identidade de operador (linhas 191 e 212–229). O filtro de homologação segue aplicado a todos os demais candidatos. A verificação completa de artefatos nas linhas 405–414 continua cobrindo formatos legados. Permanecem iguais os prazos, a conferência de versão, a transação de estoque e o tratamento de conflitos. Não houve emissão fiscal, mudança operacional para o estoquista ou execução manual do job.

Nos planos de leitura limitados a 100 pedidos, a ordenação final caiu de 960 para 202 kB. Com 15, passou de 158 para 51 kB. Na seleção do job, 23 dos 67 pedidos passaram pela primeira etapa, ante 63. As duas versões selecionaram zero vencidos naquele instante. A execução natural das 09h54 foi bem-sucedida. O catálogo confirmou as duas definições revisadas, os mesmos privilégios e RLS nas quatro tabelas da leitura. Sem testes de interface, suítes automatizadas ou escrita de dados de teste. O cenário com pedido vencido não foi exercitado. [SCE-473 e SCE-474](../auditorias/roadmap-otimizacao-consumo-supabase.md#17122026--temporários-resumos-e-conclusão-de-pedidos-sce-472-a-sce-474) detalham as amostras, os caminhos no ERP e no app e a reversão.
