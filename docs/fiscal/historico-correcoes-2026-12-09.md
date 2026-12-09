# Histórico de correções — 09/12/2026

## XML diferente com a mesma chave da NF-e de entrada

**Problema e causa.** Ao importar uma nota com chave já cadastrada, o sistema tentava mesclar os dados. Quando número, série, modelo, emitente ou destinatário divergiam, encerrava com erro, sem oferecer a substituição solicitada. A tabela normalizada dos itens também podia conservar linhas antigas quando a nova versão tinha menos itens.

**Solução.** O fluxo de importação do ERP compara o texto completo do XML. Se ele for exatamente igual ao já salvo, informa que esta NF-e já está cadastrada com o mesmo XML e não grava nada. Se a chave for igual e o XML for diferente, apresenta as versões cadastrada e recebida, com opções para cancelar ou confirmar. A confirmação substitui os campos e os itens pelo XML novo, remove linhas normalizadas de itens que não constam mais no documento e não mescla os valores fiscais antigos. Os vínculos manuais dos itens antigos também são limpos para não associar produtos incorretos à versão nova. A chave de acesso e o destinatário ainda passam pelas validações existentes. O registro mantém seu identificador, seu estado de recebimento e o vínculo do recebimento já feito. Quando o fornecedor permanece o mesmo, sua associação também é mantida. Se já houve entrada no estoque, a confirmação avisa que ela não será desfeita nem refeita pela troca do XML.

**Arquivos modificados.**

- `erp/src/pages/App/Stock/InboundInvoices/hooks/useInboundDocumentImport.ts`: comparação exata, confirmação, proteção contra alteração concorrente e salvamento da substituição.
- `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundDocumentImportModal.tsx` e `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundXmlImportModal.tsx`: os dois formulários de importação do ERP usam a mesma confirmação.
- `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundDuplicateKeyAlertModal.tsx`: mostra o XML cadastrado, o novo XML, as ações de cancelar e confirmar e o aviso sobre recebimento já lançado.
- `erp/src/pages/utils/inboundNfe/services/inboundInvoicesMutationService.ts`: substitui os itens normalizados e confere que não restaram linhas do XML anterior.
- `docs/fiscal/README.md` e este histórico: registro da correção.

**Validação.** A alteração foi revisada por leitura do código e do diff. Testes automatizados não foram executados nesta etapa. Nenhuma nota operacional foi consultada ou alterada, nenhuma migration foi criada ou aplicada e nenhuma movimentação de estoque foi executada.

**Limites.** A comparação considera o XML completo como texto; diferenças de espaços, quebras de linha ou marca de codificação contam como XML diferente e pedem confirmação. A substituição não corrige nem recria um recebimento de estoque que já tenha sido lançado; essa diferença fica explícita antes de confirmar. Após substituir, os produtos dos itens precisam ser vinculados novamente quando aplicável.

## Vínculo de produto convencional em venda existente

**Problema e causa.** Ao substituir na edição um item convencional sem cadastro por um produto cadastrado, a interface exigia confirmação de alteração ou de conciliação e afirmava incorretamente que não haveria movimento retroativo. Na função `reconcile_sale_order_stock_lines`, a saída adicionada em uma venda com outras saídas era gravada com `now()` e observação de ajuste. Vendas sem saídas anteriores seguem outro trecho da função transacional de pedidos; pedidos legados também podem não ter `order_data.date`.

**Solução.** A migration preserva o fluxo transacional e a identificação das saídas, reconhece a linha temporária pelo `orderItemId` ou, para linhas legadas sem ID, pela posição, e grava a saída e seus componentes na data original persistida da venda, com fallback para `orders.created_at`. Para essa vinculação não acrescenta a observação de ajuste. O caminho sem saída anterior usa a mesma referência. A edição de produto convencional sem cadastro salva diretamente; o acesso de vínculo e seus textos não anunciam conciliação ou ausência de movimentação. A confirmação continua para alterações de outros itens. Serviços, usados e salvados não são classificados como produtos convencionais pendentes. Falhas de gravação permanecem visíveis.

**Arquivos modificados.**

- `supabase/migrations/20261209140332_sale_temporary_item_original_stock_date.sql:1`: guardas por hash e redefinições pontuais das duas funções; aplicada ao projeto `hkoxhourxwlddgsfdgws` como versão `20261209140332`.
- `erp/src/pages/utils/sales/saleInventoryRules.ts:31`, `erp/src/pages/utils/sales/saleItemInventorySync.ts:45` e `erp/src/pages/utils/orderMutation/orderItemStockReconciliation.ts:51`: identificação do item convencional pendente e remoção de texto legado incompatível.
- `erp/src/pages/App/SalesOrder/modals/ItemMovementChangeConfirmModal.tsx:18`, `modals/OrderEditModal.tsx:165`, `modals/order-edit-modal/hooks/useOrderEditActions.ts:86`, `hooks/useOrderEditSubModalsState.ts:18`, `components/OrderEditModalContent.tsx:105`, `components/OrderEditSubModals.tsx:91` e `components/OrderEditModalHeader.tsx:32`: salvamento direto do vínculo e remoção da confirmação específica. Os caminhos relativos a `hooks` e `components` nesta linha pertencem a `modals/order-edit-modal/`.
- `erp/src/pages/App/SalesOrder/components/form/ProductReconciliationItems.tsx:26`, `OrderHistoryList/components/OrderOptionsMenu.tsx:60` e `OrderHistoryList/components/OrderMenuActiveActions.tsx:66`: apresentação e elegibilidade do vínculo.
- `erp/src/pages/App/SalesOrder/ItemsTable/TemporaryProductWarning.tsx:23`, `BodyRowMobile.tsx:195` e `BodyRowDesktopCollapsed.tsx:56`: remoção das orientações substituídas sobre conciliação e saída retroativa.
- `erp/src/pages/App/SalesOrder/modals/order-edit-modal/hooks/useOrderEditActions.stock.test.tsx:28`, `ItemsTable/TemporaryProductWarning.test.tsx:10`, `OrderHistoryList/__tests__/OrderCardAndMenuActions.test.tsx:26` e `erp/src/pages/utils/__tests__/saleInventoryRules.test.ts:20`: cenários de interface e classificação. Os caminhos relativos nesta linha pertencem a `erp/src/pages/App/SalesOrder/`, salvo o último.
- `docs/negocio/vendas/regras-estoque-vendas.md:19`: regra do vínculo posterior e limite conhecido da apuração em presença de inventário posterior.
- `docs/fiscal/README.md:8` e este histórico: registro da mudança e da evidência.

**Validação.** As cinco suítes focadas de edição e regras passaram (36 testes); após acrescentar o cenário de venda atendida, a suíte de edição passou novamente com nove testes. Os dois novos cenários do menu passaram isoladamente. A execução completa de `OrderCardAndMenuActions.test.tsx` teve quatro falhas em expectativas de rótulos e indicador preexistentes: `Editar Venda`, `Editar pedido` e `AGENDAMENTO PENDENTE`; o código vigente já apresentava outros textos ou estruturas. A inspeção remota confirmou as duas funções atualizadas, suas assinaturas, configurações de segurança e permissões anteriores. A rotina de edição pelo assistente do aplicativo usa a mesma RPC; não foi localizada uma tela nativa equivalente de edição de itens de venda. A prova de gravação com fixture própria autorizada, incluindo data, quantidade, idempotência e saldo efetivamente persistidos, permanece pendente; a conferência de definição e os testes com mocks não comprovam esses comportamentos no PostgreSQL. Nenhuma venda operacional foi editada como teste.

**Inventário e custo.** A função existente `apply_order_document_stock_delta` altera o saldo atual, ainda que a saída tenha data anterior. Um inventário físico posterior à venda pode já ter incorporado a retirada; por isso não se afirma que o saldo fique correto nesse cenário. A linha do tempo de estoque considera `targetStock` como saldo do instante da contagem, o que também pode divergir do delta aplicado agora. O custo materializado é o vigente no processamento, não uma reconstrução comprovada do custo histórico da venda. O cenário depende de prova isolada e decisão sobre a regra de inventário antes de ser declarado alinhado.

## Status de recebimento e vinculação dos produtos da NF-e de entrada

**Problema e causa.** O cabeçalho dos detalhes exibia apenas “Pendente” quando `status_recebimento` estava pendente. Esse estado indica que a nota ainda está disponível para gerar um recebimento no estoque; ele é independente dos vínculos dos itens, que podem estar completos. A lista já mostrava “Disponível” e “Vinculação Completa” em etiquetas separadas, mas o detalhe não deixava essa diferença clara.

**Solução.** O detalhe agora mostra “Disponível para recebimento” para o estado de recebimento pendente e apresenta uma segunda etiqueta para a vinculação dos itens: completa, pendente ou não aplicável para fornecedor exclusivo de Salvados. A lógica de completude reutiliza o mesmo verificador da lista. Nenhum status ou dado operacional foi alterado.

**Arquivos modificados.**

- `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundInvoiceDetailsModal.tsx`: rótulos claros e apresentação separada do estado de recebimento e da vinculação.
- `erp/src/pages/App/Stock/InboundInvoices/modals/__tests__/InboundInvoiceDetailsModal.test.tsx`: cenário de nota disponível para recebimento com produtos já vinculados.
- `docs/fiscal/README.md` e este histórico: registro da correção.

**Validação.** O teste focado do modal foi executado após a alteração e confirmou os dois estados simultaneamente. Não houve consulta ou escrita no banco; nenhuma migration foi necessária.
