# Histórico de Correções — 31/12/2026

**Data:** 31 de Dezembro de 2026  
**Escopo:** Banco de Dados PostgreSQL (`public.auto_fulfill_scheduled_orders`, `public.auto_fulfill_scheduled_sales`), Edição de Vendas (`OrderEditModal`, `orderUpdateService`) e Menu de Ações de Pedidos Atendidos (`CancelScheduledSaleButton`).  
**Regra de produto preservada:** O MoranteHub não utiliza CC-e; nenhuma regra tributária, XML, SEFAZ, emissão ou proibição de CC-e foi alterada.

---

## 1. Erro ao salvar edição de venda retornada para "Agendado" (`ORDER_VERSION_CONFLICT` e regressão de `autoFulfillExempt`)

### Problema identificado e sintomas observados
- Ao clicar em **Voltar a agendado** em uma venda já marcada como atendida (`fulfilled`) cuja data agendada já havia passado (ex.: pedido `a946efe7-1a87-4a2e-b350-3be2e193d367`, agendado para `30/12/2026`, revertido manualmente em `31/12/2026`), e em seguida abrir **Editar venda**, o operador não conseguia concluir o salvamento da edição.
- As tentativas de salvar retornavam HTTP `400` (`ORDER_VERSION_CONFLICT`), traduzido em `orderUpdateService.ts` com a mensagem enganosa `"O pedido mudou durante a conferência fiscal. Reabra a edição para revisar os dados atuais."` (mesmo em pedidos sem nota fiscal vinculada), enquanto `useOrderEditPersistence.ts` mascarava o erro no toast como `"Falha ao atualizar pedido."`.

### Causa raiz técnica comprovada
1. **Regressão no banco (`public.auto_fulfill_scheduled_orders` e `public.auto_fulfill_scheduled_sales`):**
   - Ao executar **Voltar a agendado**, o ERP grava `status = 'scheduled'` e `order_data.autoFulfillExempt = true` para impedir que a conclusão automática volte o pedido imediatamente para `fulfilled`.
   - O filtro `order_data->>'autoFulfillExempt' <> 'true'`, originalmente presente em `20261013015527_auto_fulfill_match_ui_deadline.sql` (linha 66), foi perdido em reescritas posteriores de `public.auto_fulfill_scheduled_orders()` (incluindo `20261223160049_optimize_auto_fulfill_scheduled_orders_partial_index.sql`).
   - Com isso, o job `pg_cron` (executado a cada minuto) marcava o pedido como `fulfilled` novamente logo na virada do minuto (`12:30:00` e `12:34:00` nos logs reais), alterando `orders.updated_at` enquanto o modal de edição ainda estava aberto e causando `ORDER_VERSION_CONFLICT` na RPC `update_order_with_inventory_transaction_if_version`.
2. **Perda de `autoFulfillExempt` ao salvar edição sem mudar agendamento:**
   - `buildUpdatedOrder` (`orderEditPayload.ts`) não preservava `effectiveOrder.autoFulfillExempt` quando o operador editava outros campos mantendo a mesma data de agendamento, e permitia que `shouldAutoFulfillScheduledSaleOnEdit` recolocasse o status em `fulfilled`.
3. **Mensagem de conflito enganosa e toast genérico:**
   - `orderUpdateService.ts` (linhas 293–296) atribuía qualquer `ORDER_VERSION_CONFLICT` com `expectedUpdatedAt` à `"conferência fiscal"`.
   - `useOrderEditPersistence.ts` (linha 38) ignorava `error.message` e exibia sempre `"Falha ao atualizar pedido."`.

### Arquivos e linhas modificados
- [`supabase/migrations/20261231130000_restore_auto_fulfill_exempt_guard.sql`](../../supabase/migrations/20261231130000_restore_auto_fulfill_exempt_guard.sql) — aplicada no Supabase operacional (`hkoxhourxwlddgsfdgws`, migration `restore_auto_fulfill_exempt_guard`).
- [`erp/src/pages/App/SalesOrder/modals/order-edit-modal/utils/orderEditPayload.ts`](../../erp/src/pages/App/SalesOrder/modals/order-edit-modal/utils/orderEditPayload.ts#L45-L67).
- [`erp/src/pages/utils/orderMutation/orderUpdateService.ts`](../../erp/src/pages/utils/orderMutation/orderUpdateService.ts#L291-L297).
- [`erp/src/pages/App/SalesOrder/modals/order-edit-modal/hooks/useOrderEditPersistence.ts`](../../erp/src/pages/App/SalesOrder/modals/order-edit-modal/hooks/useOrderEditPersistence.ts#L36-L43).
- [`erp/src/pages/App/SalesOrder/modals/order-edit-modal/__tests__/orderEditModalModules.test.ts`](../../erp/src/pages/App/SalesOrder/modals/order-edit-modal/__tests__/orderEditModalModules.test.ts).

### Solução implementada
- Restaurada a verificação `pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(... ->> 'autoFulfillExempt'), ''), 'false')) <> 'true'` em `public.auto_fulfill_scheduled_orders()` (no filtro de `v_candidate_ids`, no `WHERE` principal e na revalidação transacional dentro do `LOOP`) e em `public.auto_fulfill_scheduled_sales()`, sem `DROP`/`TRUNCATE` e preservando índices, ACLs e regras fiscais.
- `buildUpdatedOrder` agora preserva `autoFulfillExempt: true` e bloqueia reatendimento automático quando o pedido retornou a agendado e o agendamento não foi alterado; se o operador alterar o agendamento (ex.: nova data futura), a isenção é limpa normalmente.
- Mensagem de `ORDER_VERSION_CONFLICT` unificada para `"O pedido mudou durante o salvamento. Reabra a edição para revisar os dados atuais."`, e `useOrderEditPersistence` agora exibe `error.message` no toast.

---

## 2. Ocultação do botão "Cancelar venda" em pedidos já atendidos (`fulfilled`)

### Problema identificado e causa raiz
- No menu de ações do histórico de vendas do ERP, pedidos com status **Atendido** (`fulfilled`) ainda exibiam o botão **Cancelar venda** ao lado de **Gerar Pedido de Devolução**.
- Em [`CancelScheduledSaleButton.tsx`](../../erp/src/pages/App/SalesOrder/OrderHistoryList/components/CancelScheduledSaleButton.tsx#L44-L62), a expressão `canInspectCancellation` incluía `|| getGoodsCirculationState(order) !== 'none'`, o que avaliava como `true` para qualquer pedido `fulfilled`.

### Solução implementada
- [`erp/src/pages/App/SalesOrder/OrderHistoryList/components/CancelScheduledSaleButton.tsx`](../../erp/src/pages/App/SalesOrder/OrderHistoryList/components/CancelScheduledSaleButton.tsx#L44-L62): restringida a exibição do botão exclusivamente a pedidos agendados (`scheduled`, `agendado`, `aguardando retirada`) que não estejam em status atendido/entregue (`fulfilled`, `atendido`, `delivered`, `entregue`, `retirado`, `completed`, `concluido`, `concluído`) nem com circulação concluída (`getGoodsCirculationState(order) === 'completed'`). Em pedidos atendidos, permanece disponível **Gerar Pedido de Devolução** (`canGenerateReturn`).
- Conferido o app mobile (`mobile/src/features/orders/` e `OrderDetailsModal.tsx`): não possui botão de cancelamento de venda nem edição de venda; a correção no banco cobre ambas as plataformas.
- [`erp/src/pages/App/SalesOrder/OrderHistoryList/__tests__/CancelScheduledSaleButton.test.tsx`](../../erp/src/pages/App/SalesOrder/OrderHistoryList/__tests__/CancelScheduledSaleButton.test.tsx#L149-L158): adicionado teste garantindo ausência do botão em todos os status atendidos/entregues.

---

## 3. Validações executadas
- Migration `restore_auto_fulfill_exempt_guard` aplicada no Supabase operacional (`hkoxhourxwlddgsfdgws`) e conferida via `pg_proc` (`has_exempt_guard = true` em `auto_fulfill_scheduled_orders` e `auto_fulfill_scheduled_sales`).
- Vitest (`erp`):
  - `CancelScheduledSaleButton.test.tsx`: **18/18 passaram**.
  - `orderEditModalModules.test.ts`: **11/11 passaram**.
  - `orderCreationAtomicity.test.ts`: **37/37 passaram**.
