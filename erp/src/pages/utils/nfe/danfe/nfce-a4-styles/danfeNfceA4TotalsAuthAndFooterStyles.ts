export const DANFE_NFCE_A4_TOTALS_AUTH_AND_FOOTER_STYLES = `
    .totals-payment-container {
      display: block;
      margin: 0;
      border: 0 solid #000;
      border-width: 0 1px 1px;
    }
    .totals-panel,
    .payments-panel {
      min-width: 0;
      border: 0;
      padding: 0;
      background: #fff;
    }
    .totals-panel .section-title,
    .payments-panel .section-title { border-width: 0 0 1px; }
    .totals-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(23mm, 1fr));
    }
    .totals-cell {
      min-width: 0;
      padding: 3px 4px;
      border-right: 1px solid #000;
    }
    .totals-cell:last-child { border-right: 0; }
    .totals-label {
      display: block;
      min-height: 14px;
      font-size: 6.2px;
      line-height: 1.1;
      text-transform: uppercase;
    }
    .totals-value {
      display: block;
      margin-top: 2px;
      font-size: 8px;
      font-weight: 800;
      text-align: right;
      white-space: nowrap;
    }
    .totals-cell-total {
      font-weight: 900;
      background: #f2f2f2;
    }
    .totals-cell-total .totals-label { font-size: 6.5px; }
    .totals-cell-total .totals-value { font-size: 9.5px; font-weight: 900; }
    .payments-panel {
      border-top: 1px solid #000;
    }
    table.payment-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      color: #000;
    }
    .payment-table th,
    .payment-table td {
      padding: 3px 5px;
      text-align: left;
      vertical-align: middle;
      border-bottom: 1px solid #000;
    }
    .payment-table th {
      font-size: 6.8px;
      font-weight: 900;
      text-transform: uppercase;
    }
    .payment-table td {
      font-size: 8px;
    }
    .payment-table th + th,
    .payment-table td + td {
      border-left: 1px solid #000;
    }
    .payment-table th:last-child,
    .payment-table td:last-child {
      width: 27mm;
      text-align: right;
    }
    .payment-table tbody tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .payment-table tbody tr:last-child td {
      border-bottom: 0;
    }
    .payment-table .payments-paid-total td {
      font-weight: 900;
      background: #f2f2f2;
    }
    .payment-table .change-row td {
      font-weight: 700;
    }
    .taxes-banner {
      margin: 0;
      padding: 3px 5px;
      background: #fff;
      border: 0 solid #000;
      border-width: 0 1px 1px;
      font-size: 7.5px;
      color: #000;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .qr-svg-wrapper {
      width: 30mm;
      height: 30mm;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #fff;
      padding: 2mm;
      border: 1px solid #000;
    }
    .qr-svg-wrapper svg {
      width: 100% !important;
      height: 100% !important;
      display: block;
    }
    .authorization-card {
      margin: 0;
      border: 0 solid #000;
      border-width: 0 1px 1px;
      border-radius: 0;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .authorization-card .section-title { margin: 0; border-width: 0 0 1px; }
    .authorization-grid {
      display: grid;
      grid-template-columns: 2fr 1.35fr 1.2fr 0.85fr;
    }
    .authorization-field {
      min-width: 0;
      padding: 4px 5px;
      border-right: 1px solid #000;
      border-bottom: 0;
    }
    .authorization-field:last-child { border-right: 0; }
    .authorization-label {
      display: block;
      font-size: 6.5px;
      color: #000;
      text-transform: uppercase;
      margin-bottom: 1px;
    }
    .authorization-value {
      display: block;
      font-size: 8px;
      color: #000;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .authorization-access-key .authorization-value { font-size: 7.5px; }
    .document-notice {
      border-top: 1px solid #000;
      padding: 3px 5px;
      text-align: center;
      color: #000;
      font-size: 7.5px;
      line-height: 1.3;
    }
    .additional-info-section {
      display: grid;
      grid-template-columns: 2fr 1fr;
      border: 0 solid #000;
      border-width: 0 1px 1px;
      border-radius: 0;
      margin: 0;
      padding: 0;
      background: #fff;
      page-break-inside: auto;
      break-inside: auto;
    }
    .page-footer-core {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .additional-info-cell { min-width: 0; }
    .additional-info-cell + .additional-info-cell { border-left: 1px solid #000; }
    .additional-info-title {
      padding: 1px 3px;
      border-bottom: 1px solid #000;
      font-size: 6.5px;
      font-weight: 900;
      text-transform: uppercase;
      color: #000;
      page-break-after: avoid;
      break-after: avoid-page;
      margin: 0;
    }
    .additional-info-content {
      padding: 2px 3px;
      font-size: 7.5px;
      color: #000;
      white-space: pre-wrap;
      word-break: break-word;
      overflow-wrap: anywhere;
      line-height: 1.15;
      orphans: 3;
      widows: 3;
    }`;
