# Histórico de correções fiscais — 28/11/2026

## Emissão de NF sem alteração da venda

- **Problema identificado.** O formulário de emissão podia regravar uma venda legada ao abrir, ao salvar ou descartar um rascunho e ao transmitir. O caminho secundário pelo histórico também registrava a abertura como ação comercial. Modalidade, manuseio, agendamento, itens, valores e pagamentos precisam permanecer como foram registrados na venda.
- **Causa técnica.** A preparação, o backfill e o rascunho usavam `updateOrder`. Mesmo com `metadataOnly`, o serviço montava o payload comercial e chamava a transação de pedido e estoque. A inspeção do Supabase confirmou gatilhos de sincronização de colunas e itens, recálculo de indicadores e incremento de versão em atualizações de `orders`.
- **Correção.** A abertura recarrega a venda e resolve dados fiscais legados em memória. O formulário registra finalidade, documento do destinatário e dados fiscais dos itens em `nfe_sale_drafts`, com chave por venda e ambiente. O rascunho antigo continua legível e a primeira gravação passa para a tabela fiscal. A revisão do rascunho evita sobrescrita de outra sessão e a política de escrita confere a versão atual da venda. Ao fechar sem emitir, o modal restaura o rascunho inicial enquanto ainda possui a última revisão.
- **Emissão.** O emissor lê os fatos comerciais persistidos. Se um item legado precisar da unidade ou dos dados fiscais da variação, a preparação do formulário e o emissor consultam a mesma projeção do catálogo. A reserva confere essa fonte no banco. As escolhas fiscais e o XML ficam vinculados à tentativa. A captura legada é opcional para os chamadores anteriores.
- **Consultas.** A preparação elimina a gravação comercial e a releitura consequente. O carregamento do rascunho seleciona três campos e lê até duas linhas por venda. Uma edição usa uma gravação condicional com retorno da revisão. A consulta adicional do catálogo na API de emissão é limitada a vendas com itens legados que precisam dessa fonte. O egress faturado ficou fora desta validação.
- **Aplicativo.** Conferidos os indicadores fiscais dos cartões e o serviço de detalhes do pedido. O aplicativo consulta a situação das notas e o formulário de emissão de saída está no ERP.
- **Banco.** Migration `20261128182651` aplicada no projeto operacional `hkoxhourxwlddgsfdgws`, schema `public`. O catálogo remoto confirmou RLS, restrição de escrita às colunas do rascunho, bloqueio de acesso anônimo, função de captura exclusiva de `service_role` e a comparação da fonte legada na reserva. A consulta da função sem pedido retornou um objeto vazio. O advisor de segurança não retornou alerta para os objetos novos.

### Arquivos e linhas

| Área | Arquivos e linhas alterados |
|---|---|
| ERP — abertura | `erp/src/pages/utils/nfeEmissionSnapshotService.ts:2,13,36–38,57–71,98–102` e remoção das linhas originais 51–53, 90–95 e 116–162. `erp/src/pages/App/SalesOrder/OrderHistoryList/hooks/useOrderHistory.ts:402–403` e `erp/src/pages/App/SalesOrder/OrderActions/Index.tsx:129`. |
| ERP — formulário | `erp/src/pages/App/SalesOrder/OrderActions/NfeEmissionModal.tsx:91,170,299,409`, `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/useNfeEmission.ts:19,30,36–40,80–81,92–93,98,188`, `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/hooks/useNfePreparationForms.ts:5–16,35–56,76,91–126,140–149,160`, `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/hooks/useNfeSaleDrafts.ts:1–52` e `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/services/nfeDraftService.ts:1–69`. |
| ERP — envio | `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/hooks/useNfeEmissionActions.ts` removidas as linhas originais 13, 72 e 230–238. Removido `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/services/nfeSnapshotBackfillService.ts:1–69`. |
| API | `api/nfe/fiscalDatabaseTypes.ts:2,9–12`, `api/nfe/normal-sale/inputLoader.ts:7,33–55,80,90–95`, `api/nfe/normal-sale/items.ts:14,54–60`, `api/nfe/normal-sale/legacyItemFiscalSource.ts:1–37`, `api/nfe/item-defaults.ts:16–17,101,105–110,134` e `api/nfe/item-defaults/resolvePreparedItems.ts:3–7,11,21,29–36,94–99`. |
| Banco | `supabase/migrations/20261128182651_isolate_sale_nfe_drafts.sql:1–141`. |
| Testes | `erp/src/pages/utils/__tests__/nfeEmissionSnapshotService.test.ts:46–55,113–175,202–222`, `erp/src/pages/utils/nfe/__tests__/normalSaleInputs.test.ts:6,93–94,143–174`, `erp/src/pages/utils/nfe/__tests__/csosnConfigurationApi.test.ts:24,47–61,121–127`, `erp/src/pages/App/SalesOrder/OrderHistoryList/__tests__/useOrderHistoryQueryState.test.tsx:20,42,48,141–155`, `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/useNfeEmission.test.tsx:20–201,311–423,1777–1848,1908–1922` e `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/useNfeEmissionDraftPersistenceCases.ts:17–117`. |
| Documentação | `docs/fiscal/README.md:8`, `docs/fiscal/invariantes-arquiteturais.md:18` e este registro. |

### Validação

- Vitest com **248 testes aprovados em oito arquivos**. A cobertura inclui abertura sem atualização comercial, transporte da nota, preservação dos dados da venda, rascunho por ambiente, fila, conflito de revisão, falha de gravação, CSOSN, unidade de variação legada e autorização fiscal com transporte SEFAZ simulado.
- Playwright com Chrome headless no ERP de desenvolvimento, porta 5173 com `strictPort`. A sessão do operador carregou a venda, abriu **Emitir NF**, leu o rascunho no Supabase, alternou **Informar entrega ao cliente?** e fechou a emissão. O teste bloqueava mutações pela rede e registrou zero tentativas de gravação na operação.
- ESLint dos serviços e hooks de preparação e `git diff --check` passaram. O TypeScript fiscal reportou 34 diagnósticos em arquivos fora desta alteração.
- A prova de gravação remota com fixture própria e a transmissão real à SEFAZ ficaram pendentes de autorização específica. A publicação do código do ERP e da API também fica pendente. A migração no Supabase foi conferida após aplicação.

## Serviços da venda em Outras Despesas Acessórias (`vOutro`) e `infCpl` sem vínculo manual com produto

- **Problema identificado.** Após a remoção do seletor manual de vínculo de serviço com produto no formulário comercial em 18/11, a preparação da NF-e 55 e NFC-e 65 continuava bloqueando vendas com serviços por ausência de `linkedProductOrderItemIds`/`linkedProductOrderItemId`, impedindo a emissão e exibindo o alerta de vínculo obrigatório na aba Itens.
- **Causa raiz comprovada.** `composeServiceFiscalValues` exigia vínculo explícito para incorporar cada serviço ao `vProd` dos produtos associados e marcava serviços sem vínculo como `pendingServices`. Além disso, `api/nfe/normal-sale/items.ts` e `api/nfe/fiscalCommercialSnapshotAudit.ts` concentravam `composition.vOutroCents` no primeiro item em vez de consumir rateio por item, e `xmlItemsBlock.ts` não serializava `<vOutro>` no bloco `<det><prod>`.
- **Solução técnica.** Removida a exigência de vínculo manual de serviço a produto na composição fiscal. Todos os serviços líquidos (`> 0`) agora compõem **Outras Despesas Acessórias (`vOutro`)**, rateados proporcionalmente ao valor líquido de cada produto (`vProd - vDesc`, com fallback determinístico caso o valor líquido seja zero e distribuição de centavos por maiores restos), preservando `vProd` puro das mercadorias e somando-se às eventuais taxas de pagamento em `det/prod/vOutro` e `ICMSTot/vOutro` (conformidade W15-10 e W16-10 do MOC 7.0). As **Informações Complementares (`infAdic/infCpl`)** detalham o total e a lista de serviços acessórios, informando que foram lançados em `vOutro` rateados proporcionalmente ao valor líquido dos produtos e não são cobrados novamente em separado. Pedidos sem nenhum produto continuam bloqueados para venda de mercadoria. O modal de emissão exibe o texto explicativo e o rateio por item na aba Itens e o total de `Outras despesas (serviços)` na aba Pagamento. Vínculos históricos persistidos em pedidos antigos não são apagados nem reescritos.

### Arquivos e linhas alterados

- `erp/src/pages/utils/nfe/serviceFiscalComposition.ts:27-205`: dispensa `linkedProductOrderItemIds`/`linkedProductOrderItemId`, rateia serviços proporcionalmente em `vOutroCents` por produto, mantém `vProdCents` puro, gera texto explicativo em `additionalInformation` (`infCpl`) e bloqueia apenas quando não há produto na venda.
- `api/nfe/normal-sale/items.ts:151-169` e `api/nfe/fiscalCommercialSnapshotAudit.ts:43-55`: usam `vOutroCents` rateado por item somado a `paymentFeeItemCents[index]`.
- `erp/src/pages/utils/nfe/xml/xmlItemsBlock.ts:32-40,83-85`: inclui `<vOutro>` por item na posição oficial do XSD antes de `<indTot>`.
- `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/NfeItemsSection.tsx:288-303`, `NfeItemRow.tsx:139-143` e `NfePaymentTab.tsx:17,57,163-172`: apresentam o aviso explicativo de `vOutro`/`infCpl`, o valor rateado por item e o cartão de `Outras despesas (serviços)` no resumo financeiro.
- `erp/src/pages/utils/nfe/__tests__/serviceFiscalComposition.test.ts:1-196`, `hmlNormalSaleRuleSet.test.ts:147-370` e `NfePaymentTab.test.tsx:30-46`: atualizam e ampliam a cobertura (NF-e 55 e NFC-e 65, HML e Produção, serviço combinado com taxa de pagamento e validação de XML assinado no XSD oficial).
- `erp/server/nfe/*.cjs` e `.cjs.map`: bundles dos 18 handlers fiscais regenerados com `node erp/scripts/build-fiscal.cjs`.
- `docs/fiscal/README.md` e este arquivo: registro da regra vigente.

### Validação

- Vitest (`serviceFiscalComposition.test.ts`, `hmlNormalSaleRuleSet.test.ts`, `normalOutboundEmission.test.ts`, `normalSaleInputs.test.ts`, `NfePaymentTab.test.tsx`, `useNfeEmission.test.tsx`): **6 arquivos, 221 testes aprovados**, incluindo validação de XML assinado contra o XSD oficial (`PL_010f_v1.04`) para NF-e 55 e NFC-e 65 em Homologação e Produção.
- `node erp/scripts/build-fiscal.cjs`: 18/18 handlers compilados sem erros.
- O aplicativo móvel não contém o modal de emissão fiscal de saída; o fluxo alterado pertence ao ERP e à API fiscal. Nenhuma transmissão à SEFAZ ou alteração no banco remoto foi realizada.
