# 02/12/2026 — Atualização do status de vínculo da NF de entrada ao fechar o modal

## Problema observado

Ao abrir e fechar o modal de vinculações de uma nota fiscal de entrada, a lista podia continuar exibindo “Vinculações Pendentes”, embora o modal já mostrasse todos os itens vinculados. Na NF-e 292282, o modal apresentou 5 vinculados e 0 pendentes.

## Causa raiz

A lista do ERP comparava as notas guardadas no cache local apenas com as notas da página atual retornada pelo servidor. Uma nota já gravada no servidor, mas pertencente a outra página, era tratada como se existisse somente no navegador e acrescentada à página atual. Essa cópia podia ter vínculos antigos. Ao abrir o modal, a consulta dos vínculos globais mostrava os dados atuais; ao fechar, a atualização da lista acrescentava novamente a mesma cópia antiga.

Essa sequência foi reproduzida com uma cópia antiga da NF-e 292282 no armazenamento de um navegador headless isolado: o modal mostrava 5 vinculados e, mesmo com a primeira correção de atualização ao fechar, a cópia na lista permanecia pendente. O armazenamento do navegador do operador não foi inspecionado; a reprodução comprova essa causa possível, sem afirmar que era o único fator na sessão dele. As hipóteses anteriores deste histórico, focadas apenas na espera ou no fechamento do modal, eram insuficientes para esse caso.

## Arquivos e solução

- `erp/src/pages/App/Stock/InboundInvoices/screens/InboundInvoicesScreen.tsx` — linhas 186–189 e 354–358. Ao fechar o modal, consulta novamente a página atual, inclusive após uma consulta sem edição.
- `mobile/src/features/stock/invoices/screens/invoices-screen/InvoicesScreenContent.tsx` — linhas 82–85 e 213–214. Solicita a atualização da lista no mesmo ponto do fluxo do aplicativo.
- `erp/src/pages/utils/inboundNfe/services/inboundInvoicesLocalCacheReconciliation.ts` — linhas 7–65. Confere por identificador ou chave quais cópias locais já existem no servidor, em lotes de até 40, com prazo e cancelamento da consulta. Preserva as notas não encontradas no servidor.
- `erp/src/pages/utils/inboundNfe/services/inboundInvoicesQueryService.ts` — linhas 40 e 307–336. Mantém apenas notas comprovadamente locais como complemento à consulta remota e as pagina depois das notas do servidor, respeitando o tamanho da página.
- `erp/src/pages/utils/inboundNfe/__tests__/inboundInvoicesLocalCacheReconciliation.test.ts` — linhas 20–73. Cobre cópias em outra página, preservação de nota local, falha ou resposta inválida e divisão em lotes.

Cada fechamento solicita uma atualização da página da lista; não há recarga da lista a cada item vinculado. Quando houver cópias locais ainda não presentes na página remota, o ERP faz uma consulta adicional de `id` e `chave_acesso` por lote de até 40 candidatos. Um plano consultado para uma chave e um ID usou os índices existentes dessas colunas; não houve medição de latência, bytes ou egress. Se a conferência falhar, permanece o fallback local anterior, cujos dados podem estar desatualizados. O aplicativo não mistura esse cache local com a página remota no serviço de listagem correspondente.

## Validação

- Em consulta somente de leitura ao projeto operacional, os cinco códigos da NF-e 292282 possuíam vínculos globais com produto. Uma consulta normal do ERP mostrou “Vinculação Completa”.
- No Playwright headless, uma cópia local desatualizada da NF-e foi acrescentada somente ao armazenamento do navegador de conferência. Antes da correção do cache, a página tinha 16 linhas e seguia pendente após o modal mostrar 5 vínculos; depois, tinha 15 linhas, e a nota real aparecia na página correta com “Vinculação Completa” antes e depois de abrir e fechar o modal.
- No mesmo navegador isolado, uma nota simulada apenas local permaneceu visível após as notas remotas; uma falha simulada na conferência preservou o cache e acionou o fallback local. Nenhum dado operacional no servidor foi alterado.
- No Vitest, passaram cinco testes de reconciliação do cache e dois de paginação do ERP; em execução anterior, passaram 13 testes selecionados de lista/elegibilidade do aplicativo. Dois testes existentes do menu da tabela do ERP falharam: o cenário usa uma nota sem itens, para a qual o menu atual não exibe “Gerenciar vínculos”. O componente, a regra de dados comerciais e esses testes estão inalterados em relação ao HEAD.
- O caminho de fechamento do aplicativo foi conferido em código; não houve execução visual em telefone físico.
- `git diff --check` concluído sem erros de whitespace. Nenhuma migration, escrita direta no banco ou alteração dos passos de operação do estoque foi necessária.
