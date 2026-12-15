import { DANFE_NFCE_A4_PAGINATION_SCRIPT } from '../danfeNfceA4PaginationScript';
import { formatDanfeNfceA4Currency as formatCurrency } from '../danfeNfceA4Presentation';
import { DANFE_NFCE_A4_STYLES } from '../danfeNfceA4Styles';
import { escapeDanfeHtml } from '../danfeHtmlUtils';
import type { DanfeNfceA4ViewModel } from './danfeNfceA4ViewModel';

/** Renderiza o documento HTML A4 completo do DANFE NFC-e a partir do view-model validado. */
export function renderDanfeNfceA4Html(vm: DanfeNfceA4ViewModel): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DANFE NFC-e - Nº ${vm.invoiceNumber} (A4)</title>
  <style>${DANFE_NFCE_A4_STYLES}</style>
</head>
<body>
  <div class="no-print">
    <div class="no-print-actions">
      <button type="button" class="btn-print" onclick="window.print()">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
          <path d="M2.5 8a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z"/>
          <path d="M5 1a2 2 0 0 0-2 2v2H2a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1v1a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-1h1a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1V3a2 2 0 0 0-2-2H5zM4 3a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2H4V3zm1 5a2 2 0 0 0-2 2v1H2a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1v-1a2 2 0 0 0-2-2H5zm7 2v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1z"/>
        </svg>
        Imprimir DANFE NFC-e (A4)
      </button>
      <button type="button" class="btn-close" onclick="window.close()">Fechar</button>
    </div>
    <div>
      <span class="env-tag ${vm.isHomologacao ? 'homolog' : 'prod'}">
        ${vm.isHomologacao ? '⚠️ AMBIENTE DE HOMOLOGAÇÃO (TESTES)' : 'PRODUÇÃO'}
      </span>
      ${vm.isContingency ? `<span class="env-tag contingency">EMISSÃO EM CONTINGÊNCIA (${escapeDanfeHtml(vm.emissionType)})</span>` : ''}
    </div>
  </div>

  <main class="danfe-nfce-a4">
    <div class="danfe-pages">
      <section class="danfe-page">
    ${vm.isHomologacao ? '<div class="homologation-stripe">NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</div>' : ''}

    <!-- Hierarquia do cabeçalho: emitente; identificação do documento; consulta/QR. -->
    <header class="document-header">
      <section class="issuer-card${vm.issuerLogoUrl ? '' : ' without-logo'}">
        ${vm.issuerLogoUrl ? `<div class="issuer-logo-wrap"><img class="issuer-logo" src="${escapeDanfeHtml(vm.issuerLogoUrl)}" alt="Logotipo da empresa emitente" /></div>` : ''}
        <div class="issuer-details">
          <div class="issuer-title">${escapeDanfeHtml(vm.issuerName)}</div>
          <div class="issuer-data">${vm.issuerTaxIdLabel}: ${escapeDanfeHtml(vm.issuerTaxId)}</div>
          <div class="issuer-data">Inscrição Estadual: ${escapeDanfeHtml(vm.issuerIe)}</div>
          <div class="issuer-address">${escapeDanfeHtml(vm.issuerFullAddress)}</div>
        </div>
      </section>

      <section class="document-card">
        <div class="doc-title">DANFE NFC-e</div>
        <div class="doc-subtitle">Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica</div>
        <div class="doc-subtitle">Não permite aproveitamento de crédito de ICMS</div>
        ${vm.operationTypeLabel ? `<div class="doc-direction">${vm.operationTypeLabel}</div>` : ''}
        <div class="doc-number">NFC-e nº ${vm.invoiceNumber}</div>
        <div class="doc-meta">Série ${escapeDanfeHtml(vm.invoiceSeries)}</div>
        <div class="doc-meta">Emissão: ${escapeDanfeHtml(vm.issueDateTimeStr)}</div>
        <div class="doc-meta doc-page-counter">Folha 1/1</div>
      </section>

      <section class="consultation-header">
        <div class="key-label">Chave de acesso</div>
        <div class="key-value">${escapeDanfeHtml(vm.formattedKey)}</div>
        <div class="qr-svg-wrapper" role="img" aria-label="QR Code para consulta da NFC-e na SEFAZ">
          ${vm.qrSvg || '<div style="font-size: 8px; color: #94a3b8; text-align: center;">QR Code indisponível</div>'}
        </div>
        <div class="key-url">Consulte em ${escapeDanfeHtml(vm.sefazUrl)} ou pelo QR Code</div>
      </section>
    </header>

    <section class="consumer-card avoid-break">
      <div class="section-title">Dados do Consumidor</div>
      <div class="consumer-grid">
        <div class="consumer-field consumer-name">
          <span class="consumer-label">Nome / Razão Social</span>
          <span class="consumer-value primary">${escapeDanfeHtml(vm.displayedRecipientName)}</span>
        </div>
        <div class="consumer-field consumer-tax-id">
          <span class="consumer-label">CPF / CNPJ</span>
          <span class="consumer-value">${vm.recipientTaxIdDisplay}</span>
        </div>
        <div class="consumer-field consumer-address">
          <span class="consumer-label">Endereço</span>
          <span class="consumer-value">${escapeDanfeHtml(vm.recipientAddress || '—')}</span>
        </div>
        <div class="consumer-field consumer-municipality">
          <span class="consumer-label">Município</span>
          <span class="consumer-value">${escapeDanfeHtml(vm.recipientMunicipality || '—')}</span>
        </div>
        <div class="consumer-field consumer-state">
          <span class="consumer-label">UF</span>
          <span class="consumer-value">${escapeDanfeHtml(vm.recipientState || '—')}</span>
        </div>
      </div>
    </section>

    <section class="page-items">
    <!-- Itens e classificações exibidos exclusivamente quando constam no XML. -->
    <div class="section-title products-title">Dados dos Produtos / Serviços</div>
    <table class="items-table">
      <colgroup>${vm.itemColumnWidths.map((width) => `<col style="width: ${width};" />`).join('')}</colgroup>
      <thead>
        <tr>
          <th>Item</th>
          <th>Código</th>
          <th>Descrição do Produto / Serviço</th>
          ${vm.hasNcm ? '<th>NCM</th>' : ''}
          ${vm.hasCfop ? '<th>CFOP</th>' : ''}
          <th>Qtd.</th>
          <th>UN</th>
          <th style="text-align: right;">Vl. Unit.<br>(R$)</th>
          <th style="text-align: right;">Vl. Total<br>(R$)</th>
        </tr>
      </thead>
      <tbody>
        ${vm.itemsHtml || `<tr><td colspan="${vm.itemsColumnCount}" class="text-center">Nenhum item informado.</td></tr>`}
      </tbody>
    </table>
    </section>

    <div class="page-footer-core">
    <!-- Totais e pagamentos em quadros tabulares do modelo 65. -->
    <div class="totals-payment-container">
      <section class="totals-panel">
        <div class="section-title">Totais da NFC-e</div>
        <div class="totals-grid">
          <div class="totals-cell">
            <span class="totals-label">Qtd. total de itens</span>
            <strong class="totals-value">${vm.totalItemsCount}</strong>
          </div>
          <div class="totals-cell">
            <span class="totals-label">Valor dos produtos</span>
            <strong class="totals-value">${formatCurrency(vm.productsTotal)}</strong>
          </div>
          ${vm.discountTotal && Number(vm.discountTotal) > 0 ? `
            <div class="totals-cell">
              <span class="totals-label">Desconto</span>
              <strong class="totals-value">- ${formatCurrency(vm.discountTotal)}</strong>
            </div>
          ` : ''}
          ${vm.freightTotal && Number(vm.freightTotal) > 0 ? `
            <div class="totals-cell">
              <span class="totals-label">Frete</span>
              <strong class="totals-value">${formatCurrency(vm.freightTotal)}</strong>
            </div>
          ` : ''}
          ${vm.insuranceTotal && Number(vm.insuranceTotal) > 0 ? `
            <div class="totals-cell">
              <span class="totals-label">Seguro</span>
              <strong class="totals-value">${formatCurrency(vm.insuranceTotal)}</strong>
            </div>
          ` : ''}
          ${vm.otherExpenses && Number(vm.otherExpenses) > 0 ? `
            <div class="totals-cell">
              <span class="totals-label">Outras despesas</span>
              <strong class="totals-value">${formatCurrency(vm.otherExpenses)}</strong>
            </div>
          ` : ''}
          <div class="totals-cell totals-cell-total">
            <span class="totals-label">Total da NFC-e</span>
            <strong class="totals-value">${formatCurrency(vm.invoiceTotal)}</strong>
          </div>
        </div>
      </section>

      <section class="payments-panel">
        <div class="section-title">Forma de Pagamento</div>
        <table class="payment-table">
          <colgroup><col /><col style="width: 27mm" /></colgroup>
          <thead><tr><th>Descrição</th><th>Valor (R$)</th></tr></thead>
          <tbody>
            ${vm.paymentsHtml || '<tr><td>Pagamento não informado no XML autorizado.</td><td class="text-right">—</td></tr>'}
            ${vm.paymentsCount ? `<tr class="payments-paid-total"><td>Valor pago</td><td>${vm.paidTotalFormatted}</td></tr>` : ''}
            ${vm.changeHtml}
          </tbody>
        </table>
      </section>
    </div>

    <!-- DIVISÃO IX: TRIBUTOS LEI 12.741/2012 -->
    ${vm.estimatedTaxesText ? `<div class="taxes-banner avoid-break">${vm.estimatedTaxesText}</div>` : ''}

    <section class="authorization-card avoid-break">
      <div class="section-title">Dados da NFC-e</div>
      <div class="authorization-grid">
        <div class="authorization-field authorization-access-key">
          <span class="authorization-label">Chave de acesso</span>
          <span class="authorization-value text-mono">${escapeDanfeHtml(vm.formattedKey)}</span>
        </div>
        <div class="authorization-field">
          <span class="authorization-label">Protocolo de autorização</span>
          <span class="authorization-value">${vm.protocolText}</span>
        </div>
        <div class="authorization-field">
          <span class="authorization-label">Data e hora da autorização</span>
          <span class="authorization-value">${escapeDanfeHtml(vm.protocolDate)}</span>
        </div>
        <div class="authorization-field">
          <span class="authorization-label">Ambiente</span>
          <span class="authorization-value">${vm.isHomologacao ? 'Homologação (tpAmb=2)' : 'Produção (tpAmb=1)'}</span>
        </div>
      </div>
      ${vm.isContingency ? '<div class="document-notice">Emissão em contingência; autorização pendente de processamento.</div>' : ''}
      <div class="document-notice">Este documento é uma representação gráfica da NFC-e. Consulte a autenticidade no endereço indicado ou pelo QR Code.</div>
    </section>
    </div>

    ${vm.complementaryInfo.trim() || vm.taxAuthorityInfo.trim() ? `
      <section class="additional-info-section">
        <div class="additional-info-cell">
          <div class="additional-info-title">Informações adicionais</div>
          <div class="additional-info-content">${escapeDanfeHtml(vm.complementaryInfo)}</div>
        </div>
        <div class="additional-info-cell">
          <div class="additional-info-title">Reservado ao fisco</div>
          <div class="additional-info-content">${escapeDanfeHtml(vm.taxAuthorityInfo)}</div>
        </div>
      </section>
    ` : ''}

      </section>
    </div>
  </main>
<script>${DANFE_NFCE_A4_PAGINATION_SCRIPT}</script>
</body>
</html>`;
}
