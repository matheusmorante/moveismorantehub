import { DANFE_NFCE_A4_CHROME_STYLES } from '../danfeNfceA4ChromeStyles';

export const DANFE_NFCE_A4_BASE_LAYOUT_STYLES = `
    @page {
      size: A4 portrait;
      margin: 6mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 0;
      background: #f8fafc;
      color: #000;
      font-family: "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif;
      font-size: 9px;
      line-height: 1.15;
    }${DANFE_NFCE_A4_CHROME_STYLES}
    .danfe-nfce-a4 {
      width: calc(100% - 24px);
      max-width: 200mm;
      margin: 0 auto;
      padding: 0;
      background: #ffffff;
      box-shadow: none;
      box-sizing: border-box;
    }
    .danfe-pages {
      display: flex;
      flex-direction: column;
      gap: 5mm;
    }
    .danfe-page {
      width: 100%;
      height: 287mm;
      margin: 0 auto;
      overflow: visible;
      background: #fff;
      page-break-inside: avoid;
      break-inside: avoid;
      page-break-after: always;
      break-after: page;
    }
    .danfe-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .homologation-stripe {
      background: #fff1f2;
      border: 1px solid #e11d48;
      color: #be123c;
      padding: 3px 5px;
      text-align: center;
      font-weight: 900;
      font-size: 9px;
      letter-spacing: 0.5px;
      margin-bottom: 0;
      border-radius: 0;
      border-bottom-width: 0;
    }
    .document-header {
      display: grid;
      grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.78fr) minmax(0, 1fr);
      border: 1px solid #000;
      border-radius: 0;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .issuer-card,
    .document-card,
    .consultation-header {
      min-width: 0;
      padding: 2px 3px;
    }
    .issuer-card,
    .document-card {
      border-right: 1px solid #000;
    }
    .issuer-card {
      display: flex;
      align-items: center;
      gap: 3px;
    }
    .issuer-card.without-logo { justify-content: center; }
    .issuer-logo-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 20mm;
      min-height: 20mm;
    }
    .issuer-logo {
      display: block;
      max-width: 20mm;
      max-height: 20mm;
      object-fit: contain;
    }
    .issuer-details { min-width: 0; text-align: left; }
    .issuer-title {
      font-size: 8.5px;
      font-weight: 900;
      text-transform: uppercase;
      color: #000;
      margin-bottom: 1px;
      overflow-wrap: anywhere;
    }
    .issuer-data {
      font-size: 6.5px;
      color: #000;
      font-weight: 600;
      margin-bottom: 1px;
      overflow-wrap: anywhere;
    }
    .issuer-address {
      font-size: 6.2px;
      color: #000;
      overflow-wrap: anywhere;
      line-height: 1.1;
    }
    .document-card {
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: center;
    }
    .doc-title {
      font-size: 13px;
      font-weight: 900;
      text-transform: uppercase;
      color: #000;
    }
    .doc-subtitle {
      font-size: 6.5px;
      font-weight: 600;
      color: #000;
      margin-top: 2px;
      line-height: 1.25;
    }
    .doc-direction {
      font-size: 7px;
      margin-top: 2px;
      color: #000;
    }
    .doc-number {
      font-size: 9px;
      font-weight: 700;
      color: #000;
      margin-top: 2px;
    }
    .doc-meta {
      font-size: 6.5px;
      font-weight: 600;
      color: #000;
      margin-top: 1px;
      overflow-wrap: anywhere;
    }
    .doc-page-counter {
      font-size: 6.5px;
      font-weight: 700;
    }
    .consultation-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
    }
    .key-label {
      font-size: 6px;
      font-weight: 800;
      color: #000;
      text-transform: uppercase;
    }
    .key-value {
      width: 100%;
      margin-top: 2px;
      color: #000;
      font-size: 6.5px;
      font-weight: 700;
      letter-spacing: 0.25px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      overflow-wrap: anywhere;
      line-height: 1.1;
    }
    .consultation-header .qr-svg-wrapper {
      margin-top: 1px;
    }
    .key-url {
      margin-top: 1px;
      font-size: 6.5px;
      color: #1d4ed8;
      overflow-wrap: anywhere;
      line-height: 1.2;
    }
    .section-title {
      background: #ffffff;
      border: 0;
      border-bottom: 1px solid #000;
      padding: 2px 0 1px;
      font-size: 7px;
      font-weight: 900;
      text-transform: uppercase;
      color: #000;
      margin: 0;
      page-break-after: avoid;
      break-after: avoid-page;
    }
    .products-title {
      border-width: 0 0 1px;
    }`;
