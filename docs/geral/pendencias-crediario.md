# Pendências — Crediário e Catálogo Meta

Registro de itens pendentes aguardando retorno do operador ou publicação.

## Ficha de Crediário e Multicrediário (`CreditApplicationForm.tsx`)
- **Concluído:** opções oficiais de **Tipo de documento** (`Identidade`, `Habilitação`, `Carteira classe`, `RNE`), **Estado civil**, **Escolaridade**, **Situação residencial** e **Banco** (74 bancos) atualizadas em `erp/src/pages/App/CreditApplications/creditApplicationModel.ts`.
- **Parcialmente concluído — Cargo (`OCCUPATION_OPTIONS`):** 113 opções oficiais enviadas por print já aplicadas em `erp/src/pages/App/CreditApplications/creditApplicationModel.ts`. Faltam apenas os 3 trechos pulados na rolagem dos prints:
  1. Entre `AUXILIAR DE LABORATORIO` e `BIBLIOTECARIO, ARQUIVISTA, E MUSEOLOGO`.
  2. Entre `FEIRANTE` e `FRENTISTA`.
  3. Entre `MECANICO` (com `MEDICO` cortado) e `MUSICO (MAESTRO E INSTRUMENTISTA)`.
- **Deploy / publicação:** as migrations `20261224143000_add_credit_application_commercial_fields.sql` e `20261224144500_update_credit_application_doc_type_and_occupation.sql` já foram aplicadas no Supabase operacional (`hkoxhourxwlddgsfdgws`). Código enviado para `main` para publicação na Vercel (dev/prod).

## Catálogo Meta (Graph API)
- **Pós-deploy e reconciliação:** a correção de duplicação da descrição base e formatação do aviso de oportunidade (`*_..._*` em parágrafos separados após a descrição base), com `erp/server/secure-api/secure-integrations.cjs` regenerado, foi enviada para `main`. Após o deploy da Vercel concluir, executar/aguardar a reconciliação (`manual` ou `hourly`) para atualizar os itens reais nos catálogos WhatsApp e Ads e confirmar o resultado na Graph API.
