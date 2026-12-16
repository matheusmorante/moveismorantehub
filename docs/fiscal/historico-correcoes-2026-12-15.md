# Histórico de correções fiscais — 15/12/2026

## Modularização estrutural de consultas de NF de entrada e mais nove módulos

- **Problema identificado:** O serviço de consulta de NF-e de entrada (`inboundQueriesService.ts`, 468 linhas) concentrava resolução de intervalos de data por modo (`current_month`, `previous_month`, `current_year`, `previous_year`, `custom_month`, `custom_range`), reconciliação de itens filhos multi-fonte (`inbound_invoice_items`, JSONB `itens`, `raw_extraction` e `parseInboundNfeXml`), mapeamento completo para `InboundInvoice`, consulta paginada no Supabase, filtragem/fallback no cache local e verificação de duplicidade de chave de acesso de 44 dígitos, compondo lote de dez arquivos entre 466 e 472 linhas (`ProductAutocomplete.tsx`, `useInventoryAuditSessions.ts`, `offlineInventoryCatalog.ts`, `realtimeVoiceService.ts`, `InventoryOperationScreenContent.tsx`, `PaymentsTable/BodyRow.tsx`, `inboundQueriesService.ts`, `deliveryFlowService.ts`, `ReceiptItemsSection.tsx` e `useDeliveryFlowActions.ts`).
- **Causa raiz técnica comprovada:** Acoplamento no mesmo arquivo de helpers puros de janelas de data e busca textual local, normalização/reconciliação de linhas da nota de entrada com o orquestrador paginado e verificação de chave única NF-e, padrão semelhante aos demais módulos do lote entre UI, hooks e serviços ERP/mobile.
- **Arquivos e linhas modificados/criados (recorte fiscal):**
  - `erp/src/pages/utils/inboundNfe/services/inboundQueriesService.ts` (linhas 1–171)
  - `erp/src/pages/utils/inboundNfe/services/queries/inboundDateFilterBounds.ts` (linhas 1–81; exporta `resolveInboundDateFilterBounds` e `filterLocalInboundInvoices`)
  - `erp/src/pages/utils/inboundNfe/services/queries/inboundQueryRowMapper.ts` (linhas 1–211; exporta `reconcileInboundRowItems`, `mapSupabaseInboundInvoicePageRow`, `mapDuplicateKeyInboundInvoiceRow` e `hydrateDuplicateKeyInvoiceItems`)
- **Solução técnica implementada:** Separação estritamente estrutural dos dez módulos em 38 arquivos coesos (todos entre 40 e 293 linhas, `OVER_300=0`, `MAX_LINES=293`), preservando integralmente os contratos públicos (`fetchInboundInvoicesPage`, `fetchInboundInvoices`, `checkInboundInvoiceKeyExists`), paginação padrão de 15 registros, bypass do filtro de data em buscas por chave NF-e de 44 dígitos, reconciliação multi-origem de itens, schemas RHF+Zod do ecossistema, separação Produção/Homologação e política sem CC-e, sem tocar nos fluxos críticos SEFAZ (`api/nfe/emit.ts`, `api/nfe/transmit-operation-draft.ts`, `supabase/functions/sefaz-inbound-sync/index.ts`, motores `api/nfe/` e `NfeEmissionModal.tsx`).
- **Testes e validações executados (após a última edição de código):** Contagem nos 38 arquivos (`TOTAL_FILES=38`, `OVER_300=0`, máximo 293 linhas); ESLint ERP nos 14 arquivos `erp/src/` modificados/criados (`ESLINT_ERP_EXIT=0`, 0 erros e 0 warnings); `tsc --noEmit` no tsconfig escopado do ERP (`OUR_ERP_ERRORS=0`, 13 erros fora do lote) e em `mobile/tsconfig.json` (`OUR_MOBILE_ERRORS=0`, 96 erros fora do lote); Vitest ERP (`10 passed` de 12 suítes / `58 passed` de 63 testes), aprovando `inboundInvoicesService.test.ts` (`2/2`), `inboundInvoiceKeyPersistence.test.ts` (`5/5`), `inboundInvoicesLocalCacheReconciliation.test.ts` (`5/5`), `ProductAutocomplete.form.test.tsx` (`14/14`), `ProductAutocomplete.ai.test.tsx` (`3/3`), `ProductAutocomplete.variationDisplay.test.tsx` (`2/2`), `OperationAssignment.test.tsx` (`3/3`), `PaymentMethodSelector.test.tsx` (`1/1`), `offlineInventoryCatalog.test.ts` (`6/6`) e `offlineInventoryCatalog.sync.test.ts` (`3/3`), com falhas apenas em dois arquivos ERP não pertencentes ao lote (`InventoryOperationScreen.test.tsx` `0/3` e `useInventoryAuditWorkflow.test.tsx` `14/16`, ambos com modificações prévias no working tree); no Vitest Mobile (`vitest.mobile.config.ts`), aprovação em `deliveryFlowService.test.ts` (`14/14`), `deliveryFlowStepRules.test.ts` (`7/7`), `mobilePurchaseService.test.ts` (`7/7`) e `inventoryScanRules.test.ts` (`5/5`), permanecendo falhas em `offlineInventoryCatalog.test.ts` (`2/7`) e `offlineInventoryCatalogSync.test.ts` (`2/9`) por exigência de `stock_origins: ['normal']` em `shared-utils/stock/inventorySupplierEligibility.ts` frente às fixtures antigas sem alterar `offlineInventoryCatalogMatcher.ts`. *(Em rodada específica de `PurchaseItemsSection.test.tsx` e `tests/mobile-forms/`, persistiram falhas ambientais de `__DEV__`/mock de `lucide-react-native` em `expo-modules-core` / `inbound-invoice-details.test.tsx` e asserção antiga de `Alert` em `deliveryFlowActions.test.tsx`, enquanto `mobileProductAutocomplete.test.tsx` passou `3/3`.)*

## Modularização estrutural do modal de exportação fiscal e módulos ERP/mobile/catálogo

- **Problema identificado:** `FiscalExportModal.tsx` (473 linhas em Documentos Fiscais) reunia em um único arquivo helpers de janela mensal/filtros, controlador RHF+Zod (`fiscalExportFormSchema`), preview reativo, checkboxes de filtros múltiplos, progresso do ZIP e histórico de exportações, compondo um lote de 10 arquivos entre 473 e 492 linhas (`share/post-instructions/[token]/page.tsx`, `AssemblyListPage.tsx`, `PriceLabelArtRenderer.tsx`, `aiProductCatalogService.ts`, `useInboundInvoiceMappings.ts`, `AIChatAssistant.tsx`, `TodayDeliveriesScreen.tsx`, `perfil/page.tsx`, `FiscalExportModal.tsx` e `financialTextParser.ts`).
- **Causa raiz técnica comprovada:** Crescimento conjunto de orquestração RHF/Watch/deduplicação de prévia e renderização JSX extensa de todas as seções de filtro, tabela agregada e histórico recente no mesmo componente modal.
- **Arquivos e linhas modificados/criados (recorte fiscal):**
  - `erp/src/pages/App/FiscalDocuments/modals/FiscalExportModal.tsx` (linhas 1–228)
  - `erp/src/pages/App/FiscalDocuments/modals/fiscal-export/fiscalExportHelpers.ts` (linhas 1–97)
  - `erp/src/pages/App/FiscalDocuments/modals/fiscal-export/FiscalExportFilterCheckboxes.tsx` (linhas 1–133)
  - `erp/src/pages/App/FiscalDocuments/modals/fiscal-export/FiscalExportPreviewAndHistory.tsx` (linhas 1–185)
  - `erp/src/pages/App/FiscalDocuments/modals/fiscal-export/useFiscalExportController.ts` (linhas 1–232)
- **Solução técnica implementada:** Separação estritamente estrutural dos 10 módulos em 45 arquivos coesos (todos entre 30 e 273 linhas, `OVER_300=0`), mantendo intactos o schema RHF+Zod (`fiscalExportFormSchema`), as travas da finalidade `accounting` (Produção, autorizadas, eventos obrigatórios e exclusão de entradas), a separação Produção/Homologação, a política sem CC-e e todos os fluxos críticos de emissão SEFAZ (`api/nfe/emit.ts`, `api/nfe/transmit-operation-draft.ts`, `supabase/functions/sefaz-inbound-sync/index.ts`, motores `api/nfe/` e banco de dados).
- **Testes e validações executados (após a última edição de código):** Contagem nos 45 arquivos (`OVER_300=0`, máximo 273 linhas); ESLint ERP (`ESLINT_ERP_EXIT=0`, `0` erros, `3` warnings herdados) e ESLint Catálogo (`ESLINT_CATALOG_EXIT=0`, `0` erros, `5` warnings de `<img>`); `tsc --noEmit` sem erros novos nos módulos desta rodada (`OUR_ERP_ERRORS=0`, `OUR_CATALOG_ERRORS=0`, `OUR_MOBILE_ERRORS=0`); Vitest passando em `remainingFiscalForms.test.tsx` (`6/6`), `fiscalDocumentsComponents.test.tsx` (`5/5`), `aiProductCatalogService.test.ts` (`6/6`), `priceLabelArtworkPage.test.tsx` (`10/10`), `priceLabelEditorControls.test.tsx` (`9/9`), `priceLabelExportService.test.ts` (`11/11`) e nas 6 suítes mobile (`20/20`), além de `profileOwners.test.tsx` (`10/10` com rejeições pré-existentes do mock `sonner` sem `toast.info`) e `AIChatAssistant.test.tsx` (`24/25`, falha pré-existente no `HEAD` na linha 21). *(Também constatadas falhas pré-existentes no `HEAD` em `AssemblyListPagination.test.tsx` após `f85eb1172`, `priceLabelDataFillParent.test.tsx` com mock de renderer, `authOwners.test.tsx`, `inboundInvoiceMappingsService.test.ts` e `tests/mobile-forms/` em execução anterior do lote.)*

## Modularização estrutural do painel NCM, cadastro rápido e módulos ERP e mobile

- **Problema identificado:** `NcmManagementPanel.tsx` (482 linhas no painel administrativo fiscal) acumulava em um único componente de orquestração duas frentes de estado e validação RHF + Zod (consulta/sincronização do catálogo NCM com paginação fixa de 15 registros e gestão de detalhes/revisão em lote/correlações), integrando um lote de dez arquivos entre 480 e 484 linhas (`QuickRegisterVariationModal.tsx`, `useTechnicalFieldApplicability.ts`, `NcmManagementPanel.tsx`, `Agendamento.tsx`, `useLabelGridModelInteractions.ts`, `useOrderHistory.ts`, `SquareImageCropper.tsx`, `usePriceLabelArtworkSession.ts`, `ProductFormCompositionTab.tsx` no mobile e `useProducts.ts`).
- **Causa raiz técnica comprovada:** Concentração de múltiplos hooks de formulário (`ncmCatalogQueryFormSchema`, `ncmSyncFormSchema`, `ncmStoreActivationFormSchema`, `ncmProductReviewFormSchema`, `ncmCorrelationFormSchema` e `searchFormSchema`), callbacks assíncronos, efeitos de recarga e modais de confirmação no mesmo arquivo, repetindo padrão análogo ao de loaders, renderização de subcamadas e mutações dos demais módulos desse intervalo.
- **Arquivos e linhas modificados/criados (recorte fiscal e cadastro rápido na entrada NF-e):**
  - `erp/src/pages/App/Settings/components/fiscal/NcmManagementPanel.tsx` (linhas 1–169)
  - `erp/src/pages/App/Settings/components/fiscal/ncm-panel/useNcmCatalogActions.ts` (linhas 1–202; exporta `NCM_PAGE_SIZE`, `NCM_PAGE_SIZES` e `useNcmCatalogActions`)
  - `erp/src/pages/App/Settings/components/fiscal/ncm-panel/useNcmDetailsActions.ts` (linhas 1–252; exporta `useNcmDetailsActions`)
  - `erp/src/pages/App/Stock/InboundInvoices/modals/components/QuickRegisterVariationModal.tsx` (linhas 1–209) e subpasta `quick-register/` (`quickRegisterVariationTypes.ts` 1–68, `quickRegisterVariationMeta.ts` 1–81, `useQuickRegisterVariationLoaders.ts` 1–195, `useQuickRegisterVariationState.ts` 1–272, `QuickRegisterModeSections.tsx` 1–243)
- **Solução técnica implementada:** Extração estritamente estrutural dos dez módulos em 33 arquivos coesos (todos entre 68 e 296 linhas, `OVER_300=0`), mantendo integralmente os schemas RHF + Zod, a paginação fixa em 15 registros (`NCM_PAGE_SIZE = 15`), os serviços `ncmAdminService` e `ncmService`, o isolamento Homologação (`tpAmb = 2`) vs. Produção (`tpAmb = 1`) e a proibição de CC-e. Nenhuma regra tributária, cálculo, XML/XSD, snapshot, reserva atômica de numeração ou entrypoint SEFAZ (`api/nfe/emit.ts`, `api/nfe/transmit-operation-draft.ts`, `supabase/functions/sefaz-inbound-sync/index.ts`) foi alterado.
- **Testes e validações executados (após a última edição de código):** Contagem de linhas nos 33 arquivos da rodada (`TOTAL_FILES=33`, `OVER_300=0`, máximo 296 linhas em `ProductFormCompositionTab.tsx`); `eslint` nos 30 arquivos modificados/criados em `erp/src/` (`ESLINT_EXIT=0`, `0` erros, `5` warnings pré-existentes herdados em `SquareImageCropper.tsx:173`, `Agendamento.tsx:19-20`, `useAgendamentoController.ts:96` e `usePriceLabelArtworkSession.ts:94`); `tsc --noEmit` no tsconfig escopado do ERP (`0` erros nos arquivos da rodada, `27` erros em outros módulos) e em `mobile/tsconfig.json` (`0` erros nos arquivos da rodada, `82` pré-existentes no mobile); Vitest passando integralmente em 17 das 19 suítes ERP (`NcmManagementPanel.test.tsx` `3/3`, `AgendamentoValidation.test.tsx` `7/7`, `useOrderHistoryOperations.test.ts` `11/11`, `useOrderHistoryQueryState.test.tsx` `17/17`, `useProductsQueryState.test.tsx` `14/14`, `useProductsCatalogActions.test.ts` `4/4`, `useProductsDeletionActions.test.ts` `9/9`, `useProductsActivationValidation.test.ts` `16/16`, `useProductsActivePersistence.test.ts` `7/7`, `categoryCharacteristicDefaults.test.tsx` `2/2`, `imageCropOwners.test.tsx` `6/6`, `LabelGridModelBoundary.test.tsx` `4/4`, `labelGridModelFactory.test.ts` `2/2`, `labelGridModelPage.test.tsx` `11/11`, `labelGridModelPersistence.test.ts` `12/12`, `priceLabelArtworkPage.test.tsx` `10/10`, `priceLabelArtworkWrites.test.ts` `14/14`) e nas 2 suítes mobile (`ProductFormCompositionTab.test.tsx` `1/1`, `technicalFieldInputRules.test.ts` `16/16`), mantendo apenas 4 falhas pré-existentes no `HEAD` em `useProductTechnicalTab.test.ts` (`6/9`) e `useProductTechnicalTabGroups.test.ts` (`4/5`).

## Modularização estrutural de apresentação de falhas fiscais, formulário de produto e serviços de catálogo

- **Problema identificado:** A camada de apresentação de erros fiscais (`fiscalIssuePresentation.ts` com 494 linhas) concentrava formatação, detecção de rejeições SEFAZ/contingência, códigos de erro de schema/RPC e recomendações operacionais para etapas de preparação e transmissão em um único módulo, enquanto `QRScannerModal.tsx` (494 linhas, incluindo leitor de chave de acesso NF-e via OCR) e outros oito arquivos de produto/rotas/permissões/etiquetas (`useProductFormModal.ts` com 510 linhas, `productQueryService.ts`, `PriceHistoryModal.tsx`, `Router.tsx`, `agentPermissionGuard.ts`, `productVariationActionsService.ts`, `usePriceLabelCanvasInteractions.ts` e `mobile/.../productCharacteristics.ts`) ficavam entre 488 e 510 linhas.
- **Causa raiz técnica comprovada:** Acúmulo de mapeamentos paralelos de incidentes de preparação (`prepare_nfe_outbound_attempt`, XSD, numeração, assinatura A1) e transmissão/retorno SEFAZ (`transmit`, `cStat`, rede/timeouts) na mesma fachada de apresentação, além de lógica OCR/áudio acoplada ao controlador do scanner e regras de persistência/filtros/rotas concentradas em arquivos monolíticos.
- **Arquivos e linhas modificados/criados (recorte fiscal e leitor de chave NF-e):**
  - `erp/src/pages/utils/nfe/fiscalIssuePresentation.ts` (linhas 1–84; fachada de tipos e despachante preservando todas as exportações públicas)
  - `erp/src/pages/utils/nfe/fiscal-issue/fiscalPreparationIssuePresentation.ts` (linhas 1–217)
  - `erp/src/pages/utils/nfe/fiscal-issue/fiscalTransmissionIssuePresentation.ts` (linhas 1–217)
  - `erp/src/components/shared/dialogs/QRScannerModal.tsx` (linhas 1–153), `qr-scanner/QRScannerViewport.tsx` (linhas 1–87), `qr-scanner/useQRScannerController.ts` (linhas 1–277) e `qr-scanner/qrScannerHelpers.ts` (linhas 1–58; extração do OCR de chave de acesso NF-e e áudio)
- **Solução técnica implementada:** Separação estritamente estrutural dos 10 arquivos-alvo em 33 módulos coesos (todos com 3 a 288 linhas, zero arquivos acima de 300 linhas), mantendo intactos a ordem de precedência dos matchers fiscais (`cStat`, snapshot/source changed, XSD, A1, numeração atômica, timeouts e reconciliação), a separação entre Homologação (`tpAmb = 2`) e Produção (`tpAmb = 1`), os schemas RHF+Zod e a proibição de CC-e. Nenhuma regra tributária, transmissão SEFAZ (`api/nfe/emit.ts`, `api/nfe/transmit-operation-draft.ts`, `supabase/functions/sefaz-inbound-sync/index.ts`), schema SQL ou cálculo fiscal foi alterado.
- **Testes e validações executados:** Contagem de linhas nos 33 arquivos da rodada (`OVER_300=0`, máximo 288 linhas); `npx eslint` nos 28 arquivos em `erp/src/` (`0` erros, `2` warnings herdados de `react-compiler` em `useProductFormActions.ts:63` e `useProductFormEffects.ts:73`); `tsc --noEmit` no tsconfig escopado do ERP (`0` erros nos arquivos desta rodada; `240` erros totais em outros módulos carregados pelo grafo completo do `Router.tsx`) e em `mobile/tsconfig.json` (`0` erros nos arquivos desta rodada; `100` erros pré-existentes no projeto mobile); Vitest passando em `fiscalIssuePresentation.test.ts` (`17/17`), `NfeFiscalIssueModal.test.tsx` (`1/1`), `FiscalIssueCard.test.tsx` (`1/1`), `PriceHistoryModal.test.tsx` (`14/14`), `MergeVariation.test.tsx` (`43/43`), `priceLabelEditorControls.test.tsx` (`9/9`), `moveVariationSku.test.ts` (`12/12`), `productQueryMutations.test.ts` (`4/4`), `priceHistoryBalance.test.ts` (`1/1`), `aiProductCharacteristicsService.test.ts` (`8/8`) e `variationActionsDomain.test.ts` (`3/3`). As suítes legadas `MoveVariationFamily.test.tsx`, `useProductFormModal.variation.test.tsx`, `productCharacteristics.test.ts` (`43/45`) e `mobileProductVariationActionsService.test.ts` (`17/19`) mantiveram falhas pré-existentes já presentes no `HEAD` por mocks ou expectativas defasadas.

## Modularização estrutural de configurações fiscais, DANFE NFC-e A4, item NF-e e auditoria

- **Problema identificado:** Quatro arquivos ligados à área fiscal e de entrada/auditoria atingiam entre 496 e 498 linhas (`FiscalSettingsSection.tsx` com 498, `danfeNfceA4.ts` com 497, `NfeItemRow.tsx` com 496 e `fiscal-audit.ts` com 496 linhas), reunindo opções estáticas, subcards de formulário, renderização HTML completa do DANFE A4, autocomplete de CFOP e modos CLI de diagnóstico SEFAZ em módulos únicos.
- **Causa raiz técnica comprovada:** Crescimento incremental de blocos repetitivos de formulário, validação XML + construção de template HTML juntas no mesmo arquivo de saída DANFE, campos avançados e diagnósticos CFOP acoplados ao componente de linha da NF-e e subcomandos CLI acumulados no entrypoint de auditoria read-only.
- **Arquivos e linhas modificados/criados:**
  - `erp/src/pages/App/Settings/components/fiscal/FiscalSettingsSection.tsx` (linhas 1–236)
  - `erp/src/pages/App/Settings/components/fiscal/fiscal-settings/fiscalDefaultOptions.ts` (linhas 1–95)
  - `erp/src/pages/App/Settings/components/fiscal/fiscal-settings/FiscalSettingFieldRow.tsx` (linhas 1–78)
  - `erp/src/pages/App/Settings/components/fiscal/fiscal-settings/InverseCfopMappingsCard.tsx` (linhas 1–126)
  - `erp/src/pages/utils/nfe/danfe/danfeNfceA4.ts` (linhas 1–21; fachada preservando `canGenerateDanfeNfceQrCode`, `getDanfeNfceA4UnavailableReason` e `generateDanfeNfceA4Html`)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4/danfeNfceA4Validation.ts` (linhas 1–152)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4/danfeNfceA4ViewModel.ts` (linhas 1–192)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4/danfeNfceA4HtmlTemplate.ts` (linhas 1–231)
  - `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/NfeItemRow.tsx` (linhas 1–203)
  - `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/item-row/NfeItemCfopAutocomplete.tsx` (linhas 1–235)
  - `erp/src/pages/App/SalesOrder/OrderActions/nfe-modal/item-row/NfeItemAdvancedTaxFields.tsx` (linhas 1–153)
  - `scripts/testing/fiscal-audit.ts` (linhas 1–102)
  - `scripts/testing/fiscal-audit/operatorAndPolicyDiagnostics.ts` (linhas 1–277)
  - `scripts/testing/fiscal-audit/sefazConnectionDiagnostics.ts` (linhas 1–245)
  - `scripts/testing/fiscal-audit/sefazLatencyDiagnostics.ts` (linhas 1–223)
- **Solução técnica implementada:** Reorganização estritamente estrutural mantendo todos os módulos com até 277 linhas neste recorte (e `<= 284` linhas no lote completo de 37 arquivos), preservando integralmente validações XML/QR do DANFE NFC-e A4, marcação de ambiente (`tpAmb=2` / `tpAmb=1`), mapeamento explícito de CFOPs inversos, Ciência automática (evento 210210), CSOSN padrão `103` no item da NF-e e comportamento read-only de `fiscal-audit.ts`. Nenhuma regra tributária, cálculo, XSD, snapshot, reserva de numeração, transmissão SEFAZ (`api/nfe/emit.ts`, `api/nfe/transmit-operation-draft.ts`, `sefaz-inbound-sync`) ou proibição de CC-e foi alterada.
- **Testes e validações executados:** Contagem de linhas nos 37 arquivos da rodada (`<= 284` linhas); `npx eslint` nos 22 arquivos em `erp/src/` (`0` erros, `0` warnings); `tsc --noEmit` no tsconfig escopado do ERP (`0` erros nos arquivos modificados; `77` pré-existentes em outros arquivos), `tsc --noEmit` em `scripts/testing/fiscal-audit.ts` (`0` erros) e `mobile/tsconfig.json` (`1` erro pré-existente herdado em `useMobileProductsMutations.ts:79`; `0` novos erros, `100` totais pré-existentes); Vitest passando em `NfeItemRow.test.tsx` (`14/14`) e `orderEditFiscalAudit.test.ts` (`7/7`). A suíte legada `danfeGeneratorModules.test.ts` falhou por `ReferenceError` pré-existente no `HEAD` (`registerDanfeGeneratorHtmlCases is not defined`).

## Modularização estrutural de estilos DANFE, aba fiscal mobile e consulta de entrada

- **Problema identificado:** Três arquivos ligados à camada fiscal e de entrada ultrapassavam o teto de 500 linhas (`danfeNfceA4Styles.ts` com 624 linhas, `ProductFormFiscalTab.tsx` no app mobile com 600 linhas e `inboundInvoicesQueryService.ts` com 509 linhas), concentrando responsabilidades de estilização, busca de NCM, campos fiscais e mapeamento de consultas em módulos únicos.
- **Causa raiz técnica comprovada:** Acúmulo incremental de constantes CSS inline, subcards de formulário/busca no mesmo componente TSX e duplicação de filtros de data/busca e mapeadores de linhas nas funções de consulta de NF-e de entrada.
- **Arquivos e linhas modificados/criados:**
  - `erp/src/pages/utils/nfe/danfe/danfeNfceA4Styles.ts` (linhas 1–11; fachada de concatenação `.join('')`)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4-styles/danfeNfceA4BaseLayoutStyles.ts` (linhas 1–214)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4-styles/danfeNfceA4ConsumerAndItemsStyles.ts` (linhas 1–105)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4-styles/danfeNfceA4TotalsAuthAndFooterStyles.ts` (linhas 1–204)
  - `erp/src/pages/utils/nfe/danfe/nfce-a4-styles/danfeNfceA4MediaAndPrintStyles.ts` (linhas 1–104)
  - `mobile/src/features/products/modals/tabs/fiscal/ProductFormFiscalTab.tsx` (linhas 1–112)
  - `mobile/src/features/products/modals/tabs/fiscal/useProductFiscalNcmSearch.ts` (linhas 1–161)
  - `mobile/src/features/products/modals/tabs/fiscal/ProductFiscalIdentificationCard.tsx` (linhas 1–228)
  - `mobile/src/features/products/modals/tabs/fiscal/ProductFiscalTaxesCard.tsx` (linhas 1–272)
  - `erp/src/pages/utils/inboundNfe/services/inboundInvoicesQueryService.ts` (linhas 1–233)
  - `erp/src/pages/utils/inboundNfe/services/queries/inboundInvoicesDateAndSearchHelpers.ts` (linhas 1–87)
  - `erp/src/pages/utils/inboundNfe/services/queries/inboundInvoiceRowMapper.ts` (linhas 1–188)
- **Solução técnica implementada:** Extração estritamente estrutural mantendo todos os módulos com até 272 linhas neste recorte (e `<= 296` linhas no lote completo), preservando integralmente exportações públicas, string CSS exata do DANFE NFC-e A4 via concatenação, controles vinculados ao formulário RHF + Zod no mobile, contratos/queries do Supabase e separação de ambientes (`tpAmb`). Nenhuma regra de cálculo tributário, XML, XSD, snapshot, numeração ou transmissão SEFAZ foi alterada, nem foi introduzido fluxo de CC-e.
- **Testes e validações executados:** Verificação de contagem de linhas nos 43 arquivos do lote (todos `<= 296` linhas); `npx eslint` nos 21 arquivos de `erp/src/` modificados (`0` erros, `1` warning de `react-compiler` em `useInventoryAuditDraftQueue.ts:114`); `tsc --noEmit` no tsconfig escopado do ERP (`0` erros nos arquivos modificados; `21` pré-existentes em outros arquivos) e em `mobile/tsconfig.json` (`0` erros nos arquivos modificados; `100` pré-existentes em outros arquivos). Não foram rodados testes fiscais SEFAZ/DANFE dedicados nesta rodada porque nenhuma lógica de emissão, XML/XSD ou tributação foi modificada.

## Mapa de vendas no Dashboard

### Problema e causa

A consulta do mapa do Dashboard transferia o conteúdo inteiro de `orders.order_data` para até 50 pedidos. O mapa utiliza o endereço, as coordenadas, o tipo, o status e o total. O snapshot também contém itens, pagamentos e detalhes completos de entrega. Em uma comparação de leitura no Supabase operacional, a resposta anterior com 50 pedidos ocupou 344.485 bytes de JSON.

A consulta dos indicadores era limitada a 15 segundos na interface, mas o limite não interrompia a requisição subjacente. A consulta do mapa também não recebia o sinal de cancelamento do React Query nem tinha prazo próprio.

### Solução

O ERP seleciona do snapshot os campos usados pelo mapa, o valor dos itens e as informações necessárias à identificação dos pedidos de teste atuais e legados. Os filtros do servidor, a ordenação, o limite e a exclusão de testes continuam iguais. O mapa recebe somente as coordenadas necessárias do objeto de entrega. Os pedidos atuais que não informam coordenadas continuam usando a localização por endereço.

O serviço do mapa recebe o sinal de cancelamento e limita a leitura a 15 segundos. A RPC de indicadores conserva o prazo e a mensagem anteriores, interrompendo a requisição se o prazo for ultrapassado. A aplicação continua atualizando o painel após mudanças em pedidos e itens, reconexão ou atualização manual.

O aplicativo nativo tem um cabeçalho próprio de navegação e não possui a consulta ou o mapa alterados. Não houve mudança de regras fiscais, dados operacionais, permissões, schema ou transmissão à SEFAZ.

### Arquivos e linhas

- [Consulta de pedidos do Dashboard](../../erp/src/pages/utils/orderSyncQueries/dashboardOrdersQueries.ts#L62), linhas 2 e 62–149, contém a projeção, a reconstrução dos marcadores de teste, o cancelamento e o mapeamento.
- [Consulta de indicadores](../../erp/src/pages/App/Dashboard/dashboardMetrics.ts#L54), linhas 3 e 54–69, preserva o prazo e cancela a requisição quando ele vence.
- [Hook das consultas do Dashboard](../../erp/src/pages/App/Dashboard/hooks/useDashboardQueries.ts#L43), linha 43, encaminha o sinal de cancelamento ao mapa.
- [Testes das consultas de pedidos](../../erp/src/pages/utils/__tests__/orderSyncQueries.test.ts#L59), linhas 59–128, verificam a projeção, os marcadores legados e o prazo da leitura.
- [Testes dos indicadores](../../erp/src/pages/App/Dashboard/dashboardMetrics.test.ts#L23), linhas 23–51, verificam cancelamento e limite.
- [Testes do hook](../../erp/src/pages/App/Dashboard/hooks/useDashboardQueries.test.tsx#L82), linha 82, verificam a passagem do sinal ao mapa.
- [Comparação remota somente leitura](../../erp/src/pages/utils/__tests__/dashboardGeoMap.remote.test.ts#L1), linhas 1–71, compara os campos do contrato anterior com os da nova consulta sem registrar os dados dos pedidos.
- [Índice fiscal](README.md#referências-atuais) e [auditoria SCE-450](../auditorias/roadmap-otimizacao-consumo-supabase.md#15122026--reduzir-a-leitura-do-mapa-do-dashboard-sce-450) registram a revisão.

### Validação e limites

Passaram 27 testes locais em três arquivos do Dashboard e de consultas, incluindo os cenários de marcadores de teste e cancelamento. Em uma leitura autenticada de 50 pedidos no Supabase, a comparação preservou a ordem, os pedidos e os campos usados pelo mapa. O JSON da nova resposta ocupou 69.253 bytes, redução de 79,9% na amostra. A medição não inclui cabeçalhos ou compressão e não é uma medida oficial de cobrança.

O teste remoto foi somente de leitura e não criou dados de teste. Não foi feito teste de ponta a ponta no navegador. O consumo de CPU, RAM, leituras físicas e arquivos temporários após o uso não foi medido. A economia depende da frequência de uso do mapa e do conteúdo dos pedidos.

Uma verificação restrita de TypeScript informou 15 diagnósticos. Um está em um trecho não modificado de `fetchAllOrdersForDashboard` no mesmo arquivo. Os demais estão em dependências da consulta. Não houve diagnóstico nas linhas alteradas nesta revisão.

Para reverter, restaurar a projeção integral `order_data` e os caminhos anteriores de cancelamento em `fetchGeoMapOrders`, `useDashboardQueries` e `fetchDashboardMetrics`. A alteração não depende de migration ou atualização OTA.

## Filtro de eventos da Agenda

### Problema e causa

No aplicativo, o filtro **Eventos** exibia os eventos do calendário, mas também consultava pedidos e mantinha assinaturas de alterações e de sincronizações de pedidos. Uma leitura autenticada no Supabase operacional confirmou que a RPC de pedidos, com o escopo `agenda` e o filtro `events`, retorna IDs vazios, total zero e contadores vazios. Essas consultas e assinaturas não acrescentavam pedidos à tela nesse filtro.

### Solução

O aplicativo deixa de consultar pedidos, ler seus caches e registrar as duas assinaturas de pedidos enquanto o filtro de eventos estiver ativo. Ao retornar a outro filtro, o carregamento e as assinaturas normais são retomados. Respostas de pedidos canceladas ou substituídas não são usadas para atualizar os resumos depois da troca de filtro.

Eventos são lidos do cache quando o aparelho está offline e atualizados ao mudar o estado da conexão. Na reconexão, a leitura inclui eventos locais pendentes sem iniciar uma segunda sincronização; a fila existente continua responsável por sincronizá-los. Uma leitura remota cancelada ou com mais de dez segundos é interrompida e, em caso de falha ou prazo, a consulta usa o cache. O carregamento da tela tem limite de 15 segundos e preserva os eventos já exibidos. Uma sincronização de escrita já iniciada não é interrompida pelo limite da leitura. A tela informa quando exibe eventos salvos no aparelho.

A Agenda de eventos é própria do aplicativo. O cronograma de logística do ERP usa o escopo `erp_schedule` para entregas, retiradas e assistências e não tem o filtro de eventos alterado. Não houve migration, alteração de dados operacionais, permissões, regras fiscais ou transmissão à SEFAZ.

### Arquivos e linhas

- [Carregamento da Agenda](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.ts#L26), linhas 26, 35–41, 64, 72, 74, 93, 98–100, 105–107 e 109, dispensa pedidos e suas assinaturas no filtro e protege as etapas após cancelamento.
- [Estado e atualização dos eventos](../../mobile/src/features/schedule/hooks/useAgendaData.ts#L13), linhas 1, 7–8 e 13–74, controla carregamento, reconexão, limite e cancelamento.
- [Leitura de eventos](../../mobile/src/services/logistics/scheduleEventsService.ts#L117), linhas 4 e 117–154, evita leitura remota offline e trata prazo, cancelamento e eventos pendentes.
- [Tela da Agenda](../../mobile/src/features/schedule/screens/AgendaScreen.tsx#L204), linhas 204–208, identifica os eventos locais quando não há conexão.
- [Testes do carregamento de pedidos](../../mobile/src/features/logistics/hooks/useScopedOrderSchedule.test.tsx#L94), linhas 56–57 e 94–146, cobrem o filtro, a retomada dos demais filtros e o cancelamento.
- [Testes da tela da Agenda](../../mobile/src/features/schedule/screens/AgendaScreen.test.tsx#L98), linhas 10–11, 21, 41–53, 78–79, 94, 98–146 e 183–188, cobrem atualização, prazo e reconexão.
- [Testes da leitura de eventos](../../mobile/src/services/logistics/scheduleEventsService.test.ts#L1), linhas 1–108, cobrem cache offline, prazo, cancelamento, leitura remota e pendências na reconexão.
- [Verificação remota somente leitura](../../erp/src/pages/utils/__tests__/agendaEventsScope.remote.test.ts#L1), linhas 1–31, confirma o resultado da RPC com o operador autorizado.
- [Índice fiscal](README.md#referências-atuais) e [auditoria SCE-451](../auditorias/roadmap-otimizacao-consumo-supabase.md#15122026--evitar-consultas-de-pedidos-no-filtro-eventos-sce-451) registram a revisão.

### Validação e limites

Passaram 18 testes Vitest em três arquivos do aplicativo e o cenário existente de criação e sincronização de eventos offline em [offlineSyncAndModules.test.ts](../../mobile/src/services/offline/__tests__/offlineSyncAndModules.test.ts#L583). Também passou uma verificação autenticada somente leitura da RPC no Supabase. Não houve teste no aplicativo Android físico. Uma verificação restrita de TypeScript retornou 43 diagnósticos em dependências não alteradas e nenhum nos quatro arquivos de implementação modificados.

A economia depende da frequência de uso do filtro e da quantidade de atualizações de pedidos. Ainda não foram medidas as diferenças de CPU, memória, disco ou transferência após a implantação. Após solicitação explícita, a atualização OTA foi publicada no canal `production` para Android, runtime `1.6.2`, grupo [`6ded4617-ebad-4caf-8277-1da6b590989f`](https://expo.dev/accounts/morante/projects/mobile/updates/6ded4617-ebad-4caf-8277-1da6b590989f), a partir do commit `bf2c4af245899d20cba683f44c0a2a9723923d8c`. O Expo confirmou o grupo como atual no canal; o commit de origem foi preservado no histórico da alteração.

Na primeira tentativa, a entrada do Expo seguiu a junction de dependências até a cópia principal e a compilação falhou antes da publicação em um arquivo de estoque em edição. A entrada foi isolada sem alterar a cópia principal. A nova exportação Android passou, e o mapa do pacote confirmou a presença da otimização e a ausência do módulo de estoque que provocou a falha. Os 19 testes locais foram repetidos na cópia isolada. Para reverter o comportamento, restaurar os caminhos anteriores de carregamento, assinaturas e atualização de eventos nos arquivos relacionados acima e publicar uma versão apropriada.

## Snapshots offline de pedidos

### Problema e causa

Ao atualizar pedidos ausentes ou alterados no cache offline do aplicativo, a consulta selecionava todas as colunas de `orders`. O salvamento local utiliza apenas ID, status, tipo, cliente, total, versão, data de atualização e o JSON `order_data`; a data de criação serve de contingência. As outras colunas transferidas não eram gravadas pelo caminho revisado.

### Solução e arquivos

- [orderSnapshotCache.ts](../../mobile/src/services/offline/orderSnapshotCache.ts#L9), linhas 8–10 e 34, seleciona explicitamente os campos utilizados pelo cache, mantém `order_data` integral e inclui `notes` para a verificação de marcadores legados quando `order_data` é nulo. A fila serializada, o filtro de versões, a preservação de edições pendentes, os lotes, o prazo e o cancelamento permanecem.
- [orderSnapshotCache.test.ts](../../mobile/src/services/offline/orderSnapshotCache.test.ts#L23), linhas 23 e 27–38, acrescenta a conferência da projeção e da exclusão de marcadores legados aos testes existentes de JSON fiscal, pedidos pendentes e uso sem conexão.
- [Índice fiscal](README.md#referências-atuais) e [auditoria SCE-453](../auditorias/roadmap-otimizacao-consumo-supabase.md#15122026--reduzir-colunas-da-hidratação-offline-de-pedidos-sce-453) registram a mudança. A função é específica do cache offline do app; a busca revisada não tem equivalente de cache de pedidos no ERP.

### Validação e limites

Passaram 18 testes Vitest em quatro arquivos, cobrindo o cache offline e os chamadores de Pedidos e Agenda. Os testes usam simulações e não comprovam persistência real no aparelho. Uma comparação somente leitura no Supabase, em 15 pedidos recentes, estimou o JSON das linhas completas em 136.138 bytes e o da projeção em 103.645 bytes: 32.493 bytes ou 23,9% a menos nessa amostra, sem cabeçalhos ou compressão. A amostra é limitada e não mede egress faturado, nem a frequência de hidratações reais.

Não houve alteração de schema, permissões, dados, preço, estoque ou transmissão fiscal. CPU, RAM e disco não foram medidos depois da mudança. A alteração ainda não foi publicada por OTA. Para reverter, restaurar `select('*')` nessa leitura, sem remover o cache ou a fila de sincronização.

## Verificação local dos snapshots de pedidos

### Problema e causa

Antes de decidir quais snapshots precisam ser atualizados, o aplicativo chamava `OrderRepository.list()`, lendo e interpretando o JSON de todos os pedidos salvos no aparelho. A decisão usa somente os IDs presentes na resposta atual, a versão, a data, o indicador de resumo e o estado de alteração local pendente. A quantidade de pedidos no aparelho e o uso de memória em produção não foram medidos.

### Solução e arquivos

- [OrderRepository.ts](../../mobile/src/repositories/OrderRepository.ts#L18), linhas 18–19 e 90–126, consulta os IDs distintos em lotes de até 100, com parâmetros e seleção dos campos necessários. Se a consulta falhar ou o armazenamento devolver IDs fora do lote, usa a listagem anterior como contingência. O cancelamento interrompe os lotes restantes.
- [orderSnapshotCache.ts](../../mobile/src/services/offline/orderSnapshotCache.ts#L22), linhas 22–24, consulta os IDs da resposta atual e verifica o cancelamento antes de decidir os pedidos que precisam de hidratação. A fila, a comparação de versões e a proteção de alterações pendentes continuam.
- [OrderRepository.test.ts](../../mobile/src/repositories/OrderRepository.test.ts#L1), linhas 1–66, cobre lotes, deduplicação, dados locais, contingência e cancelamento com simulações do driver. [orderSnapshotCache.test.ts](../../mobile/src/services/offline/orderSnapshotCache.test.ts#L4), linhas 4 e 22, verifica o novo caminho no serviço e preserva os testes do snapshot e das pendências.
- [Índice fiscal](README.md#referências-atuais) e [auditoria SCE-456](../auditorias/roadmap-otimizacao-consumo-supabase.md#15122026--restringir-a-leitura-local-de-snapshots-sce-456) registram a alteração.

### Validação e limites

Passaram 22 testes Vitest em cinco arquivos do cache, repositório, Agenda e lista de pedidos. A verificação restrita de TypeScript retornou oito erros em dependências não alteradas e nenhum nos dois arquivos de implementação modificados. Os testes simulam o driver local; não comprovam persistência SQLite nem comportamento em telefone físico. A nova consulta reduz a quantidade de snapshots transferidos do armazenamento local para o JavaScript quando poucos IDs são solicitados, mas pode fazer mais consultas locais em listas com mais de 100 IDs. Tempo, RAM e I/O do aparelho não foram medidos.

Não houve alteração de schema remoto, dados operacionais, permissões ou transmissão fiscal. A quantidade de consultas ao Supabase não muda por esta etapa. O aplicativo instalado precisa de uma nova OTA para receber a mudança. Para reverter, restaurar a chamada a `OrderRepository.list()` no serviço e retirar o método seletivo, mantendo a otimização de projeção SCE-453 se ela continuar desejada.
