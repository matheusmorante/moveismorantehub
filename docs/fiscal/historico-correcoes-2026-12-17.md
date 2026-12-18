# Histórico fiscal de 17/12/2026

## NF de saída no menu Vendas sem tópicos

### Problema identificado

Na navegação do ERP, o atalho **NF de saída** (`/fiscal-documents`) estava na seção **Fiscal** do menu **Estoque**, e o usuário solicitou movê-lo para o menu **Vendas**, removendo o tópico **Operação** e exibindo todos os submenus de **Vendas** diretamente sem tópicos, inclusive **NF de saída**.

### Causa raiz técnica

A alteração anterior de 13/12/2026 havia transferido `/fiscal-documents` para `StockNavMenu`, `DesktopNav` (mapeamento de rota e visibilidade do menu `stock`), `mobileNavMenuItems` e `MobileNav`. Além disso, em versões anteriores, o menu **Vendas** agrupava itens sob o tópico **Operação** em vez de listar os submenus diretamente.

### Arquivos alterados e pontos de código

- `erp/src/components/layout/nav/menus/SalesNavMenu.tsx:14–71` — mantém todos os submenus de **Vendas** (`Pedidos de venda`, `Orçamentos`, `Assistências`, `Devoluções`) sem `DropdownGroup` (`Operação` ou `Fiscal`) e adiciona `NF de saída` (`/fiscal-documents`, protegido por `canViewFiscalOutbound`) diretamente na lista.
- `erp/src/components/layout/nav/menus/StockNavMenu.tsx:21, 71–80` — remove `NF de saída` da seção `Fiscal` do menu **Estoque** e restringe `hasFiscal` a `canViewInboundFiscal` (`NF de entrada`).
- `erp/src/components/layout/DesktopNav.tsx:42–50, 175–189` — mapeia `/fiscal-documents` para o menu ativo `salesOrder`, remove `canViewFiscalOutbound` da visibilidade do menu **Estoque** e adiciona `canViewFiscalOutbound` à visibilidade do menu **Vendas**.
- `erp/src/components/layout/mobileNavMenuItems.ts:81–88, 151–188` — move o link `NF de saída` da seção `FISCAL` de **Estoque** para a lista direta (sem `{ type: 'header' }`) de **Vendas** no drawer mobile do ERP.
- `erp/src/components/layout/MobileNav.tsx:108–113, 226` — ajusta a visibilidade de `stock`, da seção `FISCAL` de `stock` e de `salesOrder` para associar `canViewFiscalOutbound` exclusivamente a **Vendas**.
- `erp/src/components/layout/__tests__/DesktopNav.test.tsx:49–72, 124–138` — cobre exibição direta de todos os itens de **Vendas** (incluindo `NF de saída`) sem tópicos `Operação`/`Fiscal`, ativação de `salesOrder` na rota `/fiscal-documents` e ausência de `NF de saída` no menu **Estoque**.
- `erp/src/components/layout/__tests__/MobileNav.test.tsx:43–46, 95–107` — cobre exibição direta de `NF de saída` em **Vendas** sem tópicos `OPERAÇÃO`/`FISCAL` e ausência de `NF de saída` no menu **Estoque**.
- `docs/fiscal/README.md:9` — referência atual adicionada no topo do índice.

### Solução implementada

- **NF de saída** passa a ser exibida dentro do menu **Vendas**, tanto na sidebar desktop quanto no drawer mobile do ERP, junto aos demais submenus de vendas e sem nenhum cabeçalho de tópico (`Operação` ou `Fiscal`).
- A permissão `viewFiscal`, a rota `/fiscal-documents`, o fluxo fiscal e a proibição de CC-e (`FISCAL-016`) permanecem inalterados.
- **Paridade mobile (`mobile/src`):** o aplicativo nativo (`NativeOrdersScreen.tsx` e `nativeStockScreen.types.ts`) já lista os módulos de **Vendas** sem tópicos e não possui tela/módulo nativo de **NF de saída**; nenhuma tela nativa nova foi criada.
- **Guia Prático do Estoque:** conferência em `docs/estoque/guia-pratico/gerar_guia.py` confirmou ausência de menção a `NF de saída`, sem impacto operacional para o estoquista.

### Testes e validações

- `npx vitest run src/components/layout/__tests__/DesktopNav.test.tsx src/components/layout/__tests__/MobileNav.test.tsx src/components/layout/hooks/__tests__/useDesktopNavPermissions.test.ts` (em `erp/`): **3 arquivos, 15 testes aprovados**.
- `git diff --check -- erp/src/components/layout/`: sem erros de formatação ou whitespace.
- Limites: validação via testes unitários com `happy-dom` e inspeção estática; não houve validação visual em navegador nem alterações de banco, XML ou transmissão SEFAZ.

---

## NF-e de entrada automática da SEFAZ completa com itens (TLS Ambiente Nacional + persistência `procNFe` + fila `consChNFe`)

### Problema identificado e sintomas observados

No ERP e no aplicativo, as NF-e de entrada recebidas automaticamente da SEFAZ (`NFeDistribuicaoDFe`) chegavam permanentemente incompletas (`resNFe`), sem itens e sem XML completo, exigindo download manual no Portal da NF-e.

### Causas raiz técnicas comprovadas

1. **Quebra de handshake TLS no Ambiente Nacional (`www.nfe.fazenda.gov.br`) desde 04/12/2026:**
   - Inspeção direta do endpoint oficial `https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx` (confirmado na tabela oficial `webServices.aspx` do Portal Nacional da NF-e) mostrou que o servidor passou a apresentar certificado Let's Encrypt Generation Y (`CN=www.nfe.fazenda.gov.br <- YR2 <- Root YR`) sem enviar o intermediário cross-signed `Root YR by ISRG Root X1`.
   - O `tls.rootCertificates` do Node.js 22 possui `ISRG Root X1` e `ISRG Root X2`, mas não `Root YR`, causando falha `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` em 100% dos envios de Ciência (`210210`) a partir de 04/12/2026 (evidenciado em `public.inbound_manifestation_events`: últimas 6 tentativas de 04/12 a 17/12 gravadas com `status = 'unknown'` e `response_xml = NULL`).
   - Além disso, o bloco `catch` em `inbound-manifestation.ts` e `processAutomaticScienceBatch.ts` não registrava o diagnóstico de transporte e marcava falhas locais pré-transmissão como `unknown`, travando permanentemente a nota contra novas tentativas mesmo sem nenhum byte enviado à SEFAZ.
2. **Descarte proposital do XML completo (`procNFe`) e bloqueio da busca pós-Ciência (herdados de 30/10/2026):**
   - `supabase/functions/sefaz-inbound-sync/utils/nsuRecovery.ts:17-20` e a RPC `public.persist_sefaz_inbound_invoice` zeravam `itens := '[]'::jsonb` e `xml_conteudo := NULL` sempre que recebiam `procNFe`/`infNFe` da SEFAZ.
   - `supabase/functions/sefaz-inbound-sync/index.ts:57-63` rejeitava qualquer chamada `consChNFe` (`accessKey`) com HTTP 409 `PORTAL_XML_REQUIRED`.
   - `api/nfe/inbound-manifestation.ts` havia removido a consulta automática `consChNFe` após Ciência registrada (`210210`), impedindo que notas já manifestadas (ex.: NF `2012` com Ciência `cStat 135` em 27/11/2026) baixassem o `procNFe`.
   - O parser da Edge Function (`xmlParser.ts`) também omitia campos fiscais completos (`emitente_ie`, `emitente_endereco`, `natureza_operacao`, `protocolo`, `informacoes_adicionais`, `valor_desconto`, `valor_seguro`, `outras_despesas`, `infAdProd`, `cEAN`, `cest`, `ipiPercent`, etc.), e a RPC não populava a tabela normalizada `public.inbound_invoice_items` nem chamava `reuse_pending_inbound_invoice_links`.

### Arquivos e objetos alterados

- **TLS e diagnóstico pré-transmissão (Backend API):**
  - `api/nfe/icpBrasilRoots.ts:1-15` — inclui os certificados oficiais cross-signed da Let's Encrypt `ISRG Root YR by ISRG Root X1` (SHA-256 `07:26:39:D0:B1:40:D5:BF:FA:E1:6A:D9:C3:F6:CC:60:86:04:06:21:F5:1E:E6:1A:6D:46:A8:91:5C:07:CF:76`) e `ISRG Root YE by ISRG Root X2` (SHA-256 `0F:C0:90:1C:CA:2B:AE:9E:9F:DB:B0:2D:50:D0:2F:10:94:F7:B3:66:72:08:69:91:B9:E8:97:62:6D:C4:85:F0`), ambos verificados criptograficamente contra `ISRG Root X1`/`ISRG Root X2` mantendo `rejectUnauthorized: true` e `TLSv1.2+`.
  - `api/nfe/sefazTransportDiagnostic.ts:100-112, 200-210` — adiciona hosts do Ambiente Nacional à whitelist segura e exporta `isPreTransmissionSefazTransportFailure`.
  - `api/nfe/nationalEnvironmentEventClient.ts:1-66` — envelopa falhas de transporte/SOAP em `SefazTransportError` sem expor segredos.
- **Banco de Dados (Migration aplicada no projeto operacional `hkoxhourxwlddgsfdgws`):**
  - `supabase/migrations/20261217184522_persist_sefaz_full_inbound_invoice_xml.sql` (versão remota `20261217184522`):
    - Amplia `inbound_manifestation_events_status_check` para incluir `'pre_transmission_failed'` (distinguindo falha local pré-transmissão de rejeição fiscal e de envio incerto `unknown`, em conformidade com `FISCAL-004`/`FISCAL-005`/`FISCAL-006`).
    - Atualiza `public.persist_sefaz_inbound_invoice(jsonb, boolean)` (`SECURITY INVOKER`, `search_path = ''`, execução restrita a `service_role`) para persistir `xml_conteudo` completo, `itens` e todos os campos fiscais quando o `procNFe` traz itens com dados comerciais válidos; sincronizar `public.inbound_invoice_items` preservando vínculos existentes; marcar itens de fornecedor exclusivo de Salvados como `not_applicable`; reaproveitar vínculos históricos via `reuse_pending_inbound_invoice_links`; e manter a proteção contra sobrescrever notas completas ou gravar XMLs com todos os itens zerados.
- **Edge Function `sefaz-inbound-sync` (publicada no Supabase operacional como versão 30, `ACTIVE`, `verify_jwt: true`):**
  - `supabase/functions/sefaz-inbound-sync/utils/xmlParser.ts:1-263` — extração completa de cabeçalho e itens alinhada aos importadores do ERP/app + `hasCommercialItemData`.
  - `supabase/functions/sefaz-inbound-sync/utils/nsuRecovery.ts:15-33` — envia `procNFe` completo e itens quando há dados comerciais válidos; zera apenas quando todos os itens vêm zerados.
  - `supabase/functions/sefaz-inbound-sync/index.ts:55-68, 240, 355-368` — reativa `consChNFe` sob a trava atômica `reserve_sefaz_direct_consult` (1 consulta a cada 5 min por CNPJ = máx. 12/h, abaixo do limite 20/h da SEFAZ) e retorna metadados `hasCommercialData`, `itemsCount` e `persisted`.
- **Fila pós-Ciência e bundle fiscal (Dev e Prod):**
  - `api/nfe/inboundXmlConsultQueue.ts:1-106` — adiciona guarda de janela oficial de 90 dias (NT 2014.002) e evita loop infinito em `full_without_commercial_data`, preservando retentativa a cada 15 minutos.
  - `api/nfe/inbound-manifestation/consultNextRegisteredSummary.ts:1-147` — módulo dedicado para consultar `consChNFe` após Ciência aceita (`registered`), confirmar persistência de XML completo com dados comerciais e registrar tentativa em `sefaz_inbound_xml_consult_attempts`.
  - `api/nfe/inbound-manifestation/processAutomaticScienceBatch.ts:1-285` e `api/nfe/inbound-manifestation.ts:1-410` — reativa fila pós-Ciência, grava `'pre_transmission_failed'` em falhas locais pré-transmissão (mantendo `'unknown'` em timeouts/resets) e sinaliza `hasMore` após Ciência aceita para iniciar a busca do XML.
  - `erp/server/nfe/*.cjs` — recompilado via `npm run build:fiscal --prefix erp`.
- **Paridade ERP, App e Guia Prático do Estoque:**
  - `erp/src/pages/utils/inboundNfe/services/sefazInboundSyncService.ts:47-50, 281-284`, `erp/src/pages/App/Stock/InboundInvoices/components/SefazSyncStatusBadge.tsx:100-106` e `mobile/src/features/stock/invoices/components/SefazSyncStatusBadge.tsx:116-122` — recarregam a lista assim que `xmlCompleted` retorna verdadeiro e mantêm a fila silenciosa em segundo plano quando `xmlLookupPending`.
  - `shared-utils/stock/inboundSummaryHelp.ts:1-5`, `erp/src/pages/App/Settings/components/fiscal/fiscal-settings/FiscalSettingFieldRow.tsx:60-74`, `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundInvoiceDetailsModal.tsx:291`, `erp/src/pages/App/Stock/InboundInvoices/modals/components/InboundDocumentImportModal.tsx:106`, `mobile/src/features/stock/invoices/modals/invoice-details/InvoiceDetailsItemsSection.tsx:115`, `mobile/src/features/stock/invoices/modals/invoice-import/InvoiceImportModal.tsx:190` — textos atualizados em paridade (ERP e App).
  - `docs/estoque/guia-pratico/gerar_guia.py:527, 531, 548`, `docs/estoque/guia-pratico/README.md:3-6`, `erp/public/guias/guia-pratico-estoque.pdf` e `output/pdf/guia-pratico-do-estoque.pdf` — regenerados (140 páginas, SHA-256 idêntico `E3A0FB25508AE21CD07457C29A15D889FCA7D9FC4D88AE12D1F9E319E7C5A1F8`, páginas 5 e 7 revisadas visualmente).
- **Testes e índice:**
  - `erp/src/pages/utils/nfe/__tests__/automaticInboundXmlQueue.test.ts`, `erp/src/pages/utils/nfe/__tests__/inboundSefazAutoXmlFix.test.ts`, `erp/src/pages/App/Stock/InboundInvoices/modals/__tests__/InboundInvoiceDetailsModal.test.tsx`, `erp/tests/mobile-forms/inbound-invoice-details.test.tsx`.
  - `docs/fiscal/README.md:9` — nova referência vigente adicionada.

### Validações e limites

- **Teste real de TLS (somente leitura `GET ?wsdl`, sem envio de evento fiscal):** `https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx?wsdl` passou com `TLS authorized: true` (`rejectUnauthorized: true`, `TLSv1.2+`) usando `ISRG Root YR by ISRG Root X1` verificado contra `ISRG Root X1`.
- **Supabase operacional (`hkoxhourxwlddgsfdgws`):** migration `20261217184522` confirmada em `supabase_migrations.schema_migrations`, ACL/SECURITY INVOKER/`search_path=""` conferidos; Edge Function `sefaz-inbound-sync` publicada na versão 30 (`ACTIVE`, `verify_jwt: true`).
- **Build fiscal:** `npm run build:fiscal --prefix erp` passou com `check-fiscal-startup.cjs` (`11/12` funções Vercel, `inbound-manifestation` validado, XSD/WASM carregados).
- **Testes automatizados (Vitest):** 6 arquivos / 23 testes aprovados (`automaticInboundXmlQueue`, `inboundSefazAutoXmlFix`, `inboundManifestationProtocol`, `sefazTransportDiagnostic`, `distDfeBridgeCredentials`, `InboundInvoiceDetailsModal`).
- **Guia Prático do Estoque:** 140 páginas, cópias idênticas, páginas 5 e 7 revisadas visualmente sem cortes/sobreposições.
- **Limites e itens operacionais pendentes:**
  - Não houve transmissão fiscal de escrita à SEFAZ nem alteração DML em eventos históricos durante esta entrega.
  - A NF `2012` (já com Ciência `cStat 135` registrada em 27/11/2026) será completada automaticamente pela fila pós-Ciência ao abrir a tela de NF de entrada após o deploy da API Vercel (e/ou em dev local).
  - As 3 notas resumo anteriores (`275687`, `133`, `135685`) ficaram com `status = 'unknown'` na tabela `inbound_manifestation_events` por causa do erro TLS ocorrido entre 04/12 e 17/12; mediante autorização explícita do operador em 17/12/2026, após confirmação de ausência de resposta SEFAZ (`cstat IS NULL`, `protocol_number IS NULL`, `response_xml IS NULL`), seus eventos (`e103aa23-eac7-49d9-8af8-f839bc80f9ec`, `ff65527a-ca25-45fe-8ba9-18beec8aa440` e `1c4ba1b9-92a5-496f-8f21-feeb63cb5b8e`) foram reclassificados para `status = 'pre_transmission_failed'` sem exclusão de histórico, liberando nova tentativa automática (`attempt_number = 2`) de Ciência + download de XML assim que a API subir na Vercel.
  - Nenhuma publicação OTA do app mobile foi executada (conforme política de OTA).
  - Proibição de CC-e (`FISCAL-016`) e separação de ambientes (`tpAmb`) permanecem intactas.

### Auditoria geral ponta a ponta e endurecimento pós-correção (17/12/2026)

Após a correção inicial, uma conferência completa de ponta a ponta (banco, RPCs, constraints, Edge Function, ponte mTLS, autenticação JWT, servidor dev/prod, ERP e aplicativo) identificou e corrigiu sete pontos adicionais antes da subida em produção:

1. **Autenticação JWT ao invocar `sefaz-inbound-sync` pela API fiscal (Crítico):**
   - **Causa raiz:** `api/nfe/inbound-manifestation.ts` instancia o cliente Supabase com `getSupabaseSecretKey()`, que prioriza `SUPABASE_SECRET_KEY` (`sb_secret_...`, chave opaca não-JWT). Sem cabeçalho explícito, `db.functions.invoke('sefaz-inbound-sync')` enviaria `Bearer sb_secret_...` para uma Edge Function com `verify_jwt: true`, causando rejeição HTTP 401.
   - **Correção:** `api/nfe/inbound-manifestation.ts:166-177` e `api/nfe/inbound-manifestation/consultNextRegisteredSummary.ts:19-35` agora repassam o cabeçalho `Authorization` (JWT do operador já validado por `authorizeFiscalOperator`) na invocação da Edge Function.
2. **Constraint `CHECK` em `sefaz_inbound_xml_consult_attempts.result` (Crítico):**
   - **Causa raiz:** `sefaz_inbound_xml_consult_attempts_result_check` aceitava somente `'full_received'`, `'summary'` e `'no_document'`, o que rejeitaria com erro SQL `23514` o registro `'full_without_commercial_data'` quando a SEFAZ devolve XML com todos os itens zerados.
   - **Correção:** Migration `supabase/migrations/20261217190846_harden_sefaz_inbound_xml_attempts_and_persistence.sql` (versão remota `20261217190846` aplicada em `hkoxhourxwlddgsfdgws`) adiciona `'full_without_commercial_data'` à constraint e alinha `sefaz_inbound_xml_consult_attempts_access_key_check` com `^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$`.
3. **Preservação de `nsu`, coluna `series` e totais em `persist_sefaz_inbound_invoice`:**
   - **Causa raiz:** Na `consChNFe`, a SEFAZ frequentemente devolve `docZip NSU="000000000000000"` (`"0"`), o que sobrescrevia o NSU real gravado no resumo; além disso, o RPC gravava apenas `serie` e deixava `series` com o padrão `'1'` (enquanto o ERP lê `row.series || row.serie || '1'`), e um XML rejeitado sem dados comerciais poderia zerar totais financeiros de um resumo.
   - **Correção:** Na mesma migration `20261217190846`, o RPC passou a ignorar `nsu = '0'` na gravação/atualização, preencher e atualizar `serie` e `series` em conjunto e proteger `valor_produtos`, `valor_total`, `valor_frete`, `valor_ipi`, `valor_icms` e `valor_icms_st` quando `v_accept_full_xml` é falso.
4. **Endurecimento do parser e retorno de erro na Edge Function `sefaz-inbound-sync` (versão 31):**
   - `supabase/functions/sefaz-inbound-sync/utils/xmlParser.ts:50-85, 130-190, 290` — `qCom` ausente/vazio passa a usar fallback `0` (evitando falso positivo de dados comerciais), atributo `nItem` de `<det>` é preservado e datas inválidas em `<dhEmi>`/`<dhSaiEnt>` são tratadas com `parseSafeIsoDate`.
   - `supabase/functions/sefaz-inbound-sync/index.ts:472-488` — falhas de persistência ou descompactação durante `consChNFe` retornam `success: false` (`INBOUND_XML_PERSISTENCE_ERROR`) em vez de serem mascaradas como `no_document`.
   - Edge Function publicada na versão **31** (`ACTIVE`, `verify_jwt: true`).
5. **Fim de fila determinístico em `api/nfe/inbound-manifestation.ts:214`:**
   - Passa `candidates.length >= 20 || xmlCandidates.length > 0` como `hasMore` para `processAutomaticScienceBatch` (que continua ativando a fila quando `registeredCount > 0`), evitando chamada extra sem trabalho quando todas as Ciências do lote único forem rejeitadas ou já processadas.
6. **Paridade de mensagens no ERP e no aplicativo (`SefazSyncStatusBadge.tsx`):**
   - `erp/src/pages/App/Stock/InboundInvoices/components/SefazSyncStatusBadge.tsx:100-115` e `mobile/src/features/stock/invoices/components/SefazSyncStatusBadge.tsx:116-132` — diferenciam aviso transitório da busca de XML (`Busca automática do XML pendente`) de reconciliação de Ciência (`Lote de Ciência pendente de reconciliação`) e limpam `automationNotice` assim que qualquer rodada subsequente conclui com `success: true`.
7. **Paridade do servidor fiscal local em desenvolvimento:**
   - `scripts/local-fiscal-dev-server.cjs:80-82` — mapeia `/api/dist-dfe` para `erp/server/nfe/dist-dfe-bridge.cjs`, espelhando `erp/vercel.json`.

**Validações pós-auditoria:**
- Migration `20261217190846` confirmada no Supabase operacional (`hkoxhourxwlddgsfdgws`), constraint `result_check` e `access_key_check` conferidas, `service_role` com `EXECUTE` e `authenticated` bloqueado.
- Edge Function `sefaz-inbound-sync` versão 31 confirmada `ACTIVE` com `verify_jwt: true`.
- `npm run build:fiscal --prefix erp` aprovado (`11/12` funções Vercel, `inbound-manifestation` e `dist-dfe-bridge` atualizados).
- Suíte Vitest reexecutada com 2 novos cenários de teste (JWT forwarding, `qCom` ausente, `nItem`, `<dhSaiEnt>` inválido e `full_without_commercial_data`).


## Janela de agendamento único na logística

A consulta da Agenda do ERP e dos cronogramas reconstruía o JSON inteiro de pedidos com uma única operação datada fora do período. A data normalizada do pedido não basta para decidir o período de uma operação. O caminho anterior passava o documento a `order_schedule_matches_trusted` até nos casos em que `order_schedule_appointment_matches` o eliminaria pela data da operação.

A [migration 20261217123707](../../supabase/migrations/20261217123707_prefilter_single_appointment_schedule_window.sql) altera exclusivamente a leitura de IDs de pedidos. As linhas 1–26 conferem as definições de origem, 28–41 preservam o contrato da RPC, 51–56 definem os limites, 141–148 identificam o agendamento único e 168–177 descartam apenas datas ISO fora do intervalo, sem pendência nem alternativas. Pedidos com várias operações, datas legadas e casos incertos seguem o processamento completo. O calendário móvel por tipo de evento continua fora desse filtro. A alteração não grava pedidos nem toca em documentos fiscais.

Os planos de leitura com 160 pedidos recentes no Supabase operacional selecionaram 26 linhas em cada versão. Os documentos submetidos à avaliação completa passaram de 158 a 38. O catálogo confirmou o mesmo corpo revisado na versão aplicada, RLS nas tabelas e execução com as permissões do chamador. [SCE-471](../auditorias/roadmap-otimizacao-consumo-supabase.md#17122026--data-de-agendamento-único-na-logística-sce-471) registra os chamadores no ERP e no aplicativo, o custo, os limites da amostra e a reversão. Não foram executadas suítes nem testes de interface.

## Resumos e conclusão automática de pedidos

Em 17/12 o plano de leitura mostrou que `read_order_summaries` expandia `order_data` na seleção compartilhada antes de duas ordenações. A automação de conclusão calculava prazos mesmo para pedidos de teste que seriam descartados pelo filtro final quando não havia operador autenticado.

A [migration 20261217125311](../../supabase/migrations/20261217125311_defer_order_summary_json_and_skip_marked_fulfillment.sql) foi aplicada no projeto operacional. As linhas 1–29 conferem as definições anteriores e os auxiliares de homologação e de teste. As linhas 31–180 mantêm o documento no formato armazenado até o fim da ordenação e o expandem uma vez por linha na projeção. A linha 66 preserva `originalTotalValue` com a coluna `original_total_value` usada no banco. A versão local anterior de 16/12 referenciava o preço unitário nesse campo. A seleção de itens legados, a remoção de campos fiscais do resumo e a ordem dos IDs foram mantidas.

A segunda função, nas linhas 182–469, antecipa só o descarte de `is_test` ou `isTest` com texto extraído igual a `true` em execução sem identidade de operador (linhas 191 e 212–229). O filtro de homologação segue aplicado a todos os demais candidatos. A verificação completa de artefatos nas linhas 405–414 continua cobrindo formatos legados. Permanecem iguais os prazos, a conferência de versão, a transação de estoque e o tratamento de conflitos. Não houve emissão fiscal, mudança operacional para o estoquista ou execução manual do job.

Nos planos de leitura limitados a 100 pedidos, a ordenação final caiu de 960 para 202 kB. Com 15, passou de 158 para 51 kB. Na seleção do job, 23 dos 67 pedidos passaram pela primeira etapa, ante 63. As duas versões selecionaram zero vencidos naquele instante. A execução natural das 09h54 foi bem-sucedida. O catálogo confirmou as duas definições revisadas, os mesmos privilégios e RLS nas quatro tabelas da leitura. Sem testes de interface, suítes automatizadas ou escrita de dados de teste. O cenário com pedido vencido não foi exercitado. [SCE-473 e SCE-474](../auditorias/roadmap-otimizacao-consumo-supabase.md#17122026--temporários-resumos-e-conclusão-de-pedidos-sce-472-a-sce-474) detalham as amostras, os caminhos no ERP e no app e a reversão.

## Vínculos históricos na Lixeira de Produtos

Na página de Produtos, a função `get_products_trash_eligibility` verificava o histórico para decidir se podia habilitar a ação de mover cada produto para a Lixeira. O filtro aplicava uma expressão regular à representação textual de todos os pedidos, documentos de entrada, recebimentos, compras e demais registros examinados, mesmo quando não havia nenhum identificador procurado.

A [migration 20261217155222](../../supabase/migrations/20261217155222_prefilter_literal_product_ids_in_trash_history.sql) confere a definição e as permissões anteriores nas linhas 1–23 e mantém o contrato nas linhas 25–31. As linhas 45–48 limitam a busca literal a 44 identificadores distintos de produtos e variações por etapa. As linhas 167–214 tratam dos pedidos, 285–338 das notas de entrada, compras e recebimentos e 467–531 das demais referências. Para lotes maiores segue o filtro original. Toda ocorrência continua passando pela mesma extração global. A ordem dos motivos de bloqueio, os vínculos normalizados, os itens legados e o retorno na ordem pedida (linhas 532–545) permanecem iguais. A alteração é interna e não modifica a operação do estoquista, a exclusão de produtos, os documentos fiscais ou o estoque.

Os planos de leitura limitados encontraram as mesmas oito ocorrências de dois IDs em 120 pedidos. Nos outros dois grupos da amostra, ambos os planos retornaram zero referências. Os tempos isolados dos três trechos diminuíram. O histórico remoto e o catálogo confirmaram a versão, o corpo instalado, o proprietário e as permissões. Não houve escrita de dados, ação fiscal, teste de interface ou execução de suítes. A consulta autenticada inteira e o custo em RAM e disco da instância não foram medidos. A [SCE-475](../auditorias/roadmap-otimizacao-consumo-supabase.md#17122026--vínculos-da-lixeira-e-contagem-de-rascunhos-sce-475-e-sce-476) registra a evidência, a cobertura do ERP e do app, os limites e a reversão.

## Alertas de estoque e operações da conclusão automática

O sino do ERP ainda examinava os produtos mesmo com a lista de condições de estoque vazia e sem correspondências pendentes de interesse de clientes. Na [migration 20261217170354](../../supabase/migrations/20261217170354_skip_idle_stock_notification_product_scans.sql), as linhas 1–28 protegem a definição anterior e mantêm a assinatura e a execução com as permissões do chamador. As linhas 81–103 devolvem a lista vazia apenas nesse caso. Uma correspondência pendente com produto mantém o caminho de leitura anterior, inclusive das variações. Uma seleção nula continua usando a condição padrão `novo`. As configurações de alerta e a leitura separada do app continuam iguais.

Nos planos limitados a 160 produtos, a busca sem condições e sem pendências passou de 160 para zero produtos examinados. Com `novo`, os dois planos encontraram 95 candidatos e 76 linhas para agregação. Não havia interesse pendente na amostra. Não foi exercitado o fluxo autenticado completo.

Em `auto_fulfill_scheduled_orders`, a leitura de cada agendamento criava um conjunto de linhas JSON mesmo para uma única operação. A [migration 20261217170741](../../supabase/migrations/20261217170741_avoid_expanding_single_fulfillment_appointments.sql) inclui as precondições e a assinatura nas linhas 1–29. As linhas 132–135 e 146–155 reutilizam a lista e leem a operação única diretamente, inclusive o valor implícito que usa o agendamento do pedido. Para várias operações continua valendo a expansão completa. Permanecem os critérios de homologação, os prazos, a conferência de versão e o bloco de atualização e estoque das linhas 269–322.

Nos planos de leitura limitados, as expansões passaram de 24 para 2. As duas versões consideraram 25 operações e não encontraram vencidos naquele instante. A execução regular das 14h08 BRT terminou com sucesso. O catálogo confirmou as definições e permissões nas duas migrations. Não houve disparo manual, emissão fiscal, escrita de teste, suíte automatizada ou teste de interface. O procedimento do estoquista não mudou. [SCE-477 a SCE-479](../auditorias/roadmap-otimizacao-consumo-supabase.md#17122026--temporários-alertas-e-agendamentos-sce-477-a-sce-479) detalham as medidas e a reversão.

## Verificação de pedidos de teste na listagem

A consulta com o documento completo verificava os marcadores de teste em `orders` e voltava a chamar o mesmo verificador imutável sobre o JSON decodificado. O plano da Lixeira mostrou ambas as chamadas. A filtragem de homologação deve continuar antes da seleção da página e dos totais.

Na [migration 20261217171330](../../supabase/migrations/20261217171330_check_order_test_markers_once_per_list_path.sql), as linhas 1–42 conferem a definição anterior, o verificador, as permissões e a assinatura. A variável da linha 52 e a decisão nas linhas 116–125 selecionam uma única verificação. Para a Lixeira do ERP o filtro usa o documento já lido. Nos demais caminhos o predicado continua diretamente na tabela, inclusive para aproveitar os índices parciais. As linhas 348 e 441 passam a decisão como parâmetro da consulta de documento completo. A opção explícita de exibir testes, a busca, a ordenação, os totais e o limite de 15 não mudaram.

A comparação limitada a 160 registros de origem encontrou 87, dos quais 64 elegíveis. A página, a ordem dos 15 IDs, o total de pedidos e a soma foram idênticos. Os acessos a blocos em cache caíram de 273 para 207. Não houve leitura fora dos buffers ou blocos temporários na amostra. Versão, corpo e permissões conferidos no banco. A conferência de clientes e dos demais filtros foi estática, sem simular sessão de operador, executar suítes, emitir documento fiscal ou gravar dados. A [SCE-480](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-480--verificação-única-de-pedidos-de-teste) registra os caminhos de ERP e app e os limites da medição.

## Leitura de itens antigos nos resumos de pedidos

A função `read_order_summaries` consultava o índice de `order_items` para cada pedido e depois percorria a mesma tabela para agrupar os itens. Em um lote de 100 pedidos, 98 já tinham esses itens. O plano anterior fazia 100 consultas extras ao índice para decidir se precisava ler o campo antigo `orders.items`.

A [migration 20261217184233](../../supabase/migrations/20261217184233_read_legacy_items_only_for_missing_order_groups.sql) verifica a assinatura, as permissões, o corpo anterior e a chave primária nas linhas 1–34. As linhas 35–64 e 86–102 mantêm a seleção dos pedidos autorizados, a agregação por pedido e a ordenação sem carregar a coluna antiga. Nas linhas 151–168, a ausência do grupo é o único motivo para procurar `orders.items` pela chave primária. A ordem de preferência continua sendo itens normalizados, lista antiga não vazia, itens em `order_data` e lista vazia. O tratamento de atributos fiscais, pagamentos, entregas, ordenação e permissões segue igual.

Os planos de leitura limitados passaram de 247 para 218 acertos em blocos compartilhados com 15 pedidos e de 1.100 para 897 com 100. Apenas dois pedidos usaram a consulta de compatibilidade em cada lote. A sequência de impressões digitais dos 100 resumos completos coincidiu. Não havia itens antigos preenchidos nos casos sem itens normalizados das amostras de agendados, rascunhos e pedidos mais antigos. A verificação desse caminho foi estática. O catálogo confirmou a versão, a definição e as permissões. Não houve teste de interface, suíte automatizada, escrita de dados ou ação fiscal. [SCE-482](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-482--itens-antigos-nos-resumos-de-pedidos) registra os caminhos do ERP e do app, os limites e a reversão.

## Custo diário por pedido

Ao salvar um pedido, o gatilho de atualização do painel podia recalcular o dia. A implementação de `refresh_dashboard_metric_day` retinha os documentos dos pedidos elegíveis, expandia os itens em conjunto, agrupava por ID e juntava os custos aos pedidos novamente. O plano de 14/12 descartou 156 pares nessa última junção.

A [migration 20261217185304](../../supabase/migrations/20261217185304_aggregate_dashboard_item_costs_per_order.sql) confere a definição, as permissões e a chave de pedidos nas linhas 1–33. As linhas 40–74 preservam o índice de data, excluem registros apagados, reutilizam o documento e mantêm os dois filtros de homologação e testes. As linhas 75–98 calculam o custo por pedido, inclusive o valor zero quando faltam itens. As linhas 100–110 preservam o registro dos totais diários.

Na comparação somente de leitura, os valores de receita, custo, lucro, quantidade de pedidos e itens sem custo coincidiram em 08/09, 12/12, 14/12 e 17/12. Em 08/09 havia duas devoluções efetivadas. Nenhuma data atingiu o limite de 100 pedidos. Os acertos em blocos compartilhados passaram de 569 para 242 em 14/12 e de 506 para 223 em 12/12. Não houve leitura física indicada nem uso de temporários nesses planos. O corpo instalado foi reconferido em 18/12, sem mudança de privilégios. [Medição e limites da SCE-483](../auditorias/roadmap-otimizacao-consumo-supabase.md#sce-483--custo-diário-por-pedido) e [definição anterior](../auditorias/reversao-metricas-pedidos-2026-12-18.md#custo-diário).
