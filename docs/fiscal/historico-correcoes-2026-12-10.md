# Histórico de correções fiscais de 10/12/2026

## Resumos comerciais de pedidos agrupam leituras

**Problema e causa.** A consulta comercial usada na listagem e na agenda repetia três buscas no banco para cada pedido da página. Os planos confirmaram a repetição nas leituras de itens, pagamentos e operações de entrega.

**Solução.** A função seleciona os pedidos visíveis e agrupa as três relações por pedido. Ela mantém o marcador de resumo, a exclusão dos campos fiscais já removidos do resumo e a hidratação comercial por ID nos fluxos que exigem um pedido completo. As regras de ambiente, emissão e persistência fiscal permanecem no fluxo existente.

**Arquivos.**

- [20261210115037_batch_order_summary_children.sql](../../supabase/migrations/20261210115037_batch_order_summary_children.sql#L18), linhas 18 a 135, função `read_order_summaries` no Supabase.
- [README.md](README.md#referências-atuais), índice da documentação vigente.
- [Roadmap do Supabase](../auditorias/roadmap-otimizacao-consumo-supabase.md#10122026--itens-pagamentos-e-entregas-dos-resumos-de-pedidos-em-lote-sce-394), registro SCE-394.

**Validação.** Amostras somente leitura de 15 e 100 IDs repetiram os mesmos tamanhos de resultado antes e depois. A redução de acessos no cache foi de cerca de 44% e 51%. A revisão estática confirmou os campos e a ordenação. O catálogo confirmou RLS, assinatura e permissões. A amostra não incluiu operações de entrega normalizadas. Nenhum cenário fiscal foi exercitado.
