# Histórico fiscal de 13/12/2026

## NF de saída no menu Fiscal

### Problema identificado

A opção **NF de saída** aparecia em **Vendas**, enquanto a NF de entrada ficava na seção **Fiscal** do menu **Estoque**. Isso separava os documentos fiscais por tipo de operação na navegação.

### Causa raiz técnica

O link `/fiscal-documents` estava declarado no componente de navegação de Vendas. A seção Fiscal do menu Estoque só considerava a permissão de NF de entrada; no menu móvel do ERP, tanto a opção quanto a verificação de permissão fiscal também estavam associadas a Vendas.

### Arquivos alterados e pontos de código

- `erp/src/components/layout/nav/menus/SalesNavMenu.tsx:8–75` — remoção da NF de saída e do separador fiscal de Vendas.
- `erp/src/components/layout/nav/menus/StockNavMenu.tsx:17–87` — seção Fiscal passa a considerar saída e entrada, cada uma protegida por sua permissão.
- `erp/src/components/layout/DesktopNav.tsx:36–53, 168–184` — rota fiscal passa a pertencer ao menu Estoque, que também aparece para quem tem acesso à NF de saída.
- `erp/src/components/layout/mobileNavMenuItems.ts:51–99, 151–193` — link movido da lista de Vendas para a seção Fiscal do menu Estoque no drawer do ERP.
- `erp/src/components/layout/MobileNav.tsx:64–116, 230–235` — permissão de saída incluída na visibilidade do menu e da seção Fiscal, e removida do agrupamento de Vendas.
- `docs/fiscal/README.md:9` — inclusão deste registro nas referências atuais.

### Solução implementada

A NF de saída agora fica ao lado da NF de entrada na seção **Fiscal** dentro de **Estoque**, nas navegações larga e móvel do ERP. O acesso continua protegido pela permissão `viewFiscal`; a rota e o fluxo fiscal não foram alterados. A inspeção de `mobile/src` não encontrou uma tela ou rota nativa de NF de saída, portanto não havia módulo correspondente no aplicativo nativo para reorganizar.

### Validações e limites

- `git diff --check` passou sem apontar erros de whitespace.
- Revisão estática confirmou que `/fiscal-documents` não permanece no menu de Vendas, aparece na seção Fiscal do ERP e continua associado a `viewFiscal`.
- Uma busca no app nativo não encontrou rota, tela ou rótulo de NF de saída. A alteração não cria um módulo nativo novo.
- Não foram executados testes automatizados nem interação de interface para esta mudança; o posicionamento visual permanece sem validação dinâmica.
