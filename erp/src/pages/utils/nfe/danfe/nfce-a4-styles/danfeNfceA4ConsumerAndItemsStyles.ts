export const DANFE_NFCE_A4_CONSUMER_AND_ITEMS_STYLES = `
    .consumer-card {
      margin: 0;
      border: 0 solid #000;
      border-width: 0 1px 1px;
      border-radius: 0;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .consumer-card .section-title { border-width: 0 0 1px; }
    .consumer-grid {
      display: grid;
      grid-template-columns: 2fr 1fr 1.5fr 0.8fr;
    }
    .consumer-field {
      min-width: 0;
      padding: 3px 5px;
      border-right: 1px solid #000;
      border-bottom: 1px solid #000;
    }
    .consumer-name { grid-column: span 2; }
    .consumer-tax-id { grid-column: span 2; border-right: 0; }
    .consumer-address { grid-column: span 2; border-bottom: 0; }
    .consumer-municipality { border-bottom: 0; }
    .consumer-state { border-right: 0; }
    .consumer-label {
      display: block;
      font-size: 6.5px;
      color: #000;
      text-transform: uppercase;
      margin-bottom: 1px;
    }
    .consumer-value {
      display: block;
      font-size: 8.5px;
      color: #000;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .consumer-value.primary { font-size: 9px; font-weight: 800; }
    table.items-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 8px;
      margin-top: 0;
      page-break-inside: auto;
    }
    table.items-table thead {
      display: table-header-group;
    }
    table.items-table th {
      background: #ffffff;
      border: 1px solid #000;
      padding: 3px 2px;
      font-size: 7px;
      font-weight: 800;
      color: #000;
      text-transform: uppercase;
      line-height: 1.05;
    }
    table.items-table td {
      border: 1px solid #000;
      padding: 3px 2px;
      color: #000;
      vertical-align: top;
      overflow-wrap: anywhere;
      line-height: 1.15;
    }
    table.items-table tbody tr:not(.table-fill-row) td {
      border-top-style: dashed;
      border-bottom-style: dashed;
    }
    table.items-table .table-fill-row td {
      height: 0;
      padding: 0;
      font-size: 0;
      line-height: 0;
      vertical-align: top;
      border-top: 0;
      border-bottom: 0;
    }
    table.items-table tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    table.items-table tr:nth-child(even) {
      background: #ffffff;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .font-bold { font-weight: 700; }
    .item-name {
      font-weight: 500;
      color: #000;
      overflow-wrap: anywhere;
    }
    .item-extra {
      font-size: 7.2px;
      color: #000;
      margin-top: 1px;
      overflow-wrap: anywhere;
    }`;
