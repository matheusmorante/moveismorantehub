# Histórico e Registro de Correções Fiscais — 23/12/2026

## Rolagem por toque na aba Itens da NF de entrada no app

- **Problema e sintoma:** foi reportado que, nos detalhes da NF de entrada no aplicativo, a aba **Itens** não rolava com o gesto de arrastar na maior parte da tela; o gesto só funcionava junto à borda direita.
- **Causa técnica:** o contêiner de tela inteira da modal usava `TouchableWithoutFeedback` com `onPress={onClose}` e envolvia o `ScrollView` vertical que mostra o conteúdo da aba. Essa camada de toque do fundo também cobria a área rolável do diálogo. O ERP usa uma área `overflow-y-auto` sem esse ancestral touchable, portanto a causa era específica da composição de gestos do React Native.
- **Solução:** o diálogo foi removido do ancestral touchable. O fechamento por toque agora pertence a um `Pressable` absoluto que fica atrás do diálogo; toques dentro dos detalhes chegam ao `ScrollView` vertical sem competir com a ação de fechar. A seleção das abas, o conteúdo fiscal e os dados de consulta não foram alterados.
- **Arquivos e linhas alterados:**
  - `mobile/src/features/stock/invoices/modals/invoice-details/InvoiceDetailsModal.tsx:62` — substitui os wrappers `TouchableWithoutFeedback` pelo fundo pressionável atrás da modal e mantém o `ScrollView` da aba.
  - `mobile/src/features/stock/invoices/modals/invoice-details/invoiceDetailsModal.styles.ts:11` — define a área absoluta do fundo.
  - `docs/fiscal/README.md:9` — adiciona esta correção às referências atuais.
- **Paridade ERP/App:** o caminho do ERP foi conferido em `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundInvoiceDetailsModal.tsx:198`; sua área rolável já é um `<main>` com `overflow-y-auto`, sem o wrapper de toque do React Native. A correção é específica ao gesto nativo e não requer alteração do ERP.
- **Validação:** revisão estática do fluxo de toque e da hierarquia visual da modal. Testes automatizados e validação em dispositivo físico não foram executados.
- **Guia Prático do Estoque:** não atualizado. A correção restaura o gesto normal de rolagem e não muda etapas, condições ou decisões do procedimento de consulta.
