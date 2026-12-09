# Regras de Estoque e CMV em Vendas — Morante Hub

Este documento especifica a mecânica de movimentação de estoque, cálculo e congelamento do Custo de Mercadoria Vendida (CMV) em vendas.

---

## ⚡ Regras Fundamentais de Estoque em Vendas

### 1. Data Efetiva da Movimentação (`order.date`)
- Toda venda agendada (`scheduled`) ou atendida (`fulfilled`) gera uma saída de estoque cuja **data de movimentação efetiva** é exatamente a data de cadastro do pedido (`order.date`).
- Isso garante alinhamento de competência contábil e curva de vendas no DRE.

### 2. CMV Materializado e Imutável
- O CMV da venda é calculado multiplicando a quantidade vendida pelo **Custo Médio Ponderado Móvel (CMPM)** vigente da variação no momento exato em que a saída é processada.
- O valor do CMV é gravado no registro da movimentação (`inventory_moves.unit_cost`) e no snapshot do pedido. Reajustes futuros no custo de aquisição do produto **NÃO** recalculam retroativamente o CMV de vendas já finalizadas.

### 3. Tratativa de Produtos Sem Cadastro (`isTemporaryProduct`)
- Enquanto estiverem sem vínculo com um produto cadastrado, itens temporários não geram saída automática nem lançamento de CMV.
- Ao editar uma venda agendada ou atendida e vincular seu item convencional temporário ao produto cadastrado, o sistema registra a saída na data original da venda, usando a data de criação do pedido se a data comercial estiver ausente.
- A saída aplica a quantidade ao saldo vigente e registra o custo vigente no processamento, conforme a regra de CMV materializado. Uma contagem física feita após a venda pode já ter refletido a retirada; a interação com esse inventário ainda precisa de prova isolada.

---

## 🔄 Fluxo de Processamento de Estoque em Venda

```mermaid
flowchart TD
    A[Salvar Pedido] --> B{Status é Scheduled ou Fulfilled?}
    B -- Não (Draft/Budget) --> C[Sem movimentação de estoque]
    B -- Sim --> D{Item é cadastrado?}
    D -- Não (isTemporaryProduct) --> E[Ignora estoque do item]
    D -- Sim --> F[Busca CMPM Atual da Variação]
    F --> G[Gera inventory_move tipo EXIT]
    G --> H[Materializa CMV = CMPM * Quantidade]
    H --> I[Marca order.stockProcessed = true]
```

---

## 🔗 Mapeamento em Código e Testes

- **Serviço de Regras**: [saleInventoryRules.ts](../../../erp/src/pages/utils/saleInventoryRules.ts) → `isStockEligibleSaleItem()`
- **Sincronização de Itens**: [saleItemInventorySync.ts](../../../erp/src/pages/utils/saleItemInventorySync.ts) → `reverseSaleItemMoves()`
- **Testes de Proteção**: [latestRulesBattery.test.ts](../../../erp/src/pages/utils/__tests__/latestRulesBattery.test.ts)
