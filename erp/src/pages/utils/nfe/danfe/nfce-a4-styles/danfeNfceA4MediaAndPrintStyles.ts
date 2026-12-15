export const DANFE_NFCE_A4_MEDIA_AND_PRINT_STYLES = `
    @media screen and (max-width: 760px) {
      .danfe-nfce-a4 {
        width: 100%;
        min-height: 0;
        padding: 0;
      }
      .document-header { grid-template-columns: 1fr 0.85fr; }
      .issuer-card { grid-column: 1 / -1; border-right: 0; border-bottom: 1px solid #000; }
      .document-card { border-right: 1px solid #000; }
    }
    @media screen and (max-width: 480px) {
      .document-header { grid-template-columns: 1fr; }
      .issuer-card,
      .document-card { border-right: 0; border-bottom: 1px solid #000; }
      .issuer-card { justify-content: flex-start; }
      .consultation-header { align-items: center; }
      .totals-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .consumer-grid { grid-template-columns: 1fr 1fr; }
      .consumer-name,
      .consumer-tax-id,
      .consumer-address { grid-column: span 2; border-right: 0; }
      .consumer-field { border-bottom: 1px solid #000; }
      .consumer-address { border-bottom: 1px solid #000; }
      .consumer-field.consumer-municipality { border-right: 1px solid #000; border-bottom: 0; }
      .consumer-field.consumer-state { border-bottom: 0; }
      .authorization-grid { grid-template-columns: 1fr 1fr; }
      .authorization-field:nth-child(2n) { border-right: 0; }
      .authorization-field:nth-child(-n + 2) { border-bottom: 1px solid #000; }
      .authorization-field:nth-child(n + 3) { border-bottom: 0; }
      .additional-info-section { grid-template-columns: 1fr; }
      .additional-info-cell + .additional-info-cell { border-top: 1px solid #000; border-left: 0; }
    }
    body.danfe-pagination-measuring .danfe-nfce-a4 {
      position: relative !important;
      width: 198mm !important;
      max-width: 198mm !important;
      margin: 0 !important;
    }
    body.danfe-pagination-measuring .danfe-pages {
      position: absolute !important;
      top: 0 !important;
      left: -10000px !important;
      display: block !important;
      width: 198mm !important;
    }
    body.danfe-pagination-measuring .danfe-page {
      width: 198mm !important;
      height: 285mm !important;
      margin: 0 !important;
    }
    body.danfe-pagination-measuring .document-header { grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.78fr) minmax(0, 1fr) !important; }
    body.danfe-pagination-measuring .issuer-card { grid-column: auto !important; border-right: 1px solid #000 !important; border-bottom: 0 !important; }
    body.danfe-pagination-measuring .document-card { border-right: 1px solid #000 !important; border-bottom: 0 !important; }
    body.danfe-pagination-measuring .totals-grid { grid-template-columns: repeat(auto-fit, minmax(23mm, 1fr)) !important; }
    body.danfe-pagination-measuring .consumer-grid { grid-template-columns: 2fr 1fr 1.5fr 0.8fr !important; }
    body.danfe-pagination-measuring .consumer-name,
    body.danfe-pagination-measuring .consumer-tax-id,
    body.danfe-pagination-measuring .consumer-address { grid-column: span 2 !important; border-right: 0 !important; }
    body.danfe-pagination-measuring .consumer-field { border-bottom: 1px solid #000 !important; }
    body.danfe-pagination-measuring .consumer-address,
    body.danfe-pagination-measuring .consumer-municipality,
    body.danfe-pagination-measuring .consumer-state { border-bottom: 0 !important; }
    body.danfe-pagination-measuring .consumer-municipality { border-right: 1px solid #000 !important; }
    body.danfe-pagination-measuring .consumer-state { border-right: 0 !important; }
    body.danfe-pagination-measuring .authorization-grid { grid-template-columns: 2fr 1.35fr 1.2fr 0.85fr !important; }
    body.danfe-pagination-measuring .authorization-field { border-bottom: 0 !important; border-right: 1px solid #000 !important; }
    body.danfe-pagination-measuring .authorization-field:last-child { border-right: 0 !important; }
    body.danfe-pagination-measuring .additional-info-section { grid-template-columns: 2fr 1fr !important; }
    body.danfe-pagination-measuring .additional-info-cell + .additional-info-cell { border-top: 0 !important; border-left: 1px solid #000 !important; }
    .avoid-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    @media print {
      body {
        background: #ffffff !important;
        color: #000000 !important;
      }
      .no-print {
        display: none !important;
      }
      .danfe-nfce-a4 {
        width: 100% !important;
        max-width: none !important;
        min-height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        border: none !important;
      }
      .danfe-pages { display: block !important; }
      .danfe-page {
        width: 100% !important;
        height: 285mm !important;
        margin: 0 !important;
      }
      .danfe-page:last-child { page-break-after: auto !important; break-after: auto !important; }
      .key-value { background: #ffffff !important; }
      .qr-svg-wrapper {
        border-color: #000 !important;
      }
    }
  `;
