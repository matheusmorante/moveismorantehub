import {
  HOMOLOGATION_FIRST_ITEM_DESCRIPTION,
  shouldUseHomologationFirstItemDescription,
} from '../../shared-utils/fiscalDocumentModel';
import { ZERO_OWN_ICMS_CSOSNS, zeroOwnIcmsGroup } from '../../shared-utils/fiscalIcmsGroups';
import type {
  DeterminedFiscalItem,
  DeterminedTaxGroup,
  FiscalDocument,
} from './fiscalSnapshot';
import {
  child,
  childElements,
  children,
  localName,
  text,
  type XmlNode,
} from './fiscalXmlAuditDom';
import {
  addNumberMismatch,
  addOptionalTextMismatch,
  addTextMismatch,
  type FiscalXmlAuditMismatch,
} from './fiscalXmlAuditHelpers';

export function compareAddress(
  mismatches: FiscalXmlAuditMismatch[],
  field: string,
  actual: XmlNode | null,
  expected: FiscalDocument['issuer']['address'] | FiscalDocument['recipient']['address']
) {
  if (!expected) {
    if (actual) mismatches.push({ field, expected: '(ausente)', actual: '(presente)' });
    return;
  }
  for (const [xmlName, value] of [
    ['xLgr', expected.street],
    ['nro', expected.number],
    ['xBairro', expected.district],
    ['cMun', expected.municipalityCode],
    ['xMun', expected.municipality],
    ['UF', expected.uf],
    ['CEP', expected.postalCode || ''],
    ['cPais', '1058'],
    ['xPais', 'BRASIL'],
  ] as const) {
    addOptionalTextMismatch(mismatches, `${field}.${xmlName}`, value, text(actual, xmlName));
  }
}

function taxGroupTag(tax: DeterminedTaxGroup): string {
  if (tax.group === 'ICMS') {
    if (tax.codeSystem === 'CSOSN') {
      if (ZERO_OWN_ICMS_CSOSNS.includes(tax.code)) return zeroOwnIcmsGroup(tax.code);
      return `ICMSSN${tax.code}`;
    }
    return `ICMS${tax.code}`;
  }
  if (tax.group === 'PIS' || tax.group === 'COFINS') {
    if (['04', '05', '06', '07', '08', '09'].includes(tax.code)) return `${tax.group}NT`;
    return `${tax.group}${['01', '02'].includes(tax.code) ? 'Aliq' : 'Outr'}`;
  }
  if (tax.group === 'IPI')
    return ['04', '05', '06', '07', '08', '09'].includes(tax.code) ? 'IPINT' : 'IPITrib';
  return tax.group;
}

function compareTaxGroup(
  mismatches: FiscalXmlAuditMismatch[],
  itemNumber: number,
  tax: DeterminedTaxGroup,
  actualContainer: XmlNode | null
) {
  const groupName = tax.group === 'ICMS' ? 'ICMS' : tax.group;
  const container = child(actualContainer, groupName);
  const expectedTag = taxGroupTag(tax);
  const expectedGroups = childElements(container, expectedTag);
  if (expectedGroups.length !== 1) {
    mismatches.push({
      field: `det[${itemNumber}].imposto.${groupName}.${expectedTag}`,
      expected: 1,
      actual: expectedGroups.length,
    });
    return;
  }
  const group = expectedGroups[0];
  const codeTag = tax.codeSystem === 'CSOSN' ? 'CSOSN' : 'CST';
  addTextMismatch(
    mismatches,
    `det[${itemNumber}].imposto.${groupName}.${expectedTag}.${codeTag}`,
    tax.code,
    text(group, codeTag)
  );
  const expectedFields = new Set<string>([codeTag]);
  if (tax.group === 'ICMS') {
    expectedFields.add('orig');
    if (tax.codeSystem === 'CST' && tax.code === '00')
      ['modBC', 'vBC', 'pICMS', 'vICMS'].forEach((field) => {
        expectedFields.add(field);
      });
    else if (tax.codeSystem === 'CSOSN') {
      const icmsValue = tax.values.vICMS;
      if (typeof icmsValue === 'number' && icmsValue !== 0)
        mismatches.push({
          field: `det[${itemNumber}].imposto.ICMS.${expectedTag}.vICMS`,
          expected: 0,
          actual: icmsValue,
        });
    }
  } else if (tax.group === 'PIS' || tax.group === 'COFINS') {
    if (!['04', '05', '06', '07', '08', '09'].includes(tax.code)) {
      expectedFields.add('vBC');
      expectedFields.add(tax.group === 'PIS' ? 'pPIS' : 'pCOFINS');
      expectedFields.add(tax.group === 'PIS' ? 'vPIS' : 'vCOFINS');
    }
  } else if (tax.group === 'IPI') {
    if (!['04', '05', '06', '07', '08', '09'].includes(tax.code)) {
      expectedFields.add('vBC');
      expectedFields.add('pIPI');
      expectedFields.add('vIPI');
    }
  }

  for (const [field, value] of Object.entries(tax.values)) {
    if (!expectedFields.has(field) || field === 'orig') continue;
    const expectedPath = `det[${itemNumber}].imposto.${groupName}.${expectedTag}.${field}`;
    if (typeof value === 'number') {
      addNumberMismatch(
        mismatches,
        expectedPath,
        value,
        text(group, field),
        field.startsWith('p') ? 0.00005 : 0.005
      );
    } else {
      addTextMismatch(mismatches, expectedPath, String(value), text(group, field));
    }
  }
  for (const field of expectedFields) {
    if (field === codeTag || field === 'orig') continue;
    if (!Object.prototype.hasOwnProperty.call(tax.values, field))
      mismatches.push({
        field: `det[${itemNumber}].imposto.${groupName}.${expectedTag}.${field}`,
        expected: '(valor ausente no snapshot fiscal)',
        actual: text(group, field) || '(ausente)',
      });
  }
  for (const field of children(group).map(localName)) {
    if (!expectedFields.has(field))
      mismatches.push({
        field: `det[${itemNumber}].imposto.${groupName}.${expectedTag}.${field}`,
        expected: '(ausente)',
        actual: '(presente)',
      });
  }
}

export function compareItem(
  mismatches: FiscalXmlAuditMismatch[],
  item: DeterminedFiscalItem,
  actual: XmlNode,
  environment: 1 | 2,
  model: '55' | '65'
) {
  const n = item.itemNumber;
  const field = `det[${n}]`;
  const product = child(actual, 'prod');
  const taxes = child(actual, 'imposto');
  const printType = model === '65' ? '4' : '1';
  const homologationName =
    n === 1 && shouldUseHomologationFirstItemDescription({ model, environment, printType })
      ? HOMOLOGATION_FIRST_ITEM_DESCRIPTION
      : item.product.description;

  addTextMismatch(mismatches, `${field}.@nItem`, String(n), actual.getAttribute('nItem') || '');
  addTextMismatch(mismatches, `${field}.prod.cProd`, item.product.code, text(product, 'cProd'));
  addTextMismatch(mismatches, `${field}.prod.xProd`, homologationName, text(product, 'xProd'));
  addOptionalTextMismatch(
    mismatches,
    `${field}.infAdProd`,
    n === 1 && homologationName !== item.product.description ? item.product.description : undefined,
    text(actual, 'infAdProd')
  );
  addTextMismatch(mismatches, `${field}.prod.NCM`, item.classification.ncm, text(product, 'NCM'));
  addOptionalTextMismatch(mismatches, `${field}.prod.CEST`, item.classification.cest, text(product, 'CEST'));
  addOptionalTextMismatch(mismatches, `${field}.prod.cBenef`, item.classification.benefitCode, text(product, 'cBenef'));
  addTextMismatch(mismatches, `${field}.prod.CFOP`, item.classification.cfop, text(product, 'CFOP'));
  addTextMismatch(mismatches, `${field}.prod.uCom`, item.classification.unit, text(product, 'uCom'));
  addNumberMismatch(mismatches, `${field}.prod.qCom`, item.product.quantity, text(product, 'qCom'), 0.00005);
  addNumberMismatch(mismatches, `${field}.prod.vUnCom`, item.product.unitValue, text(product, 'vUnCom'), 0.00005);
  addNumberMismatch(mismatches, `${field}.prod.vProd`, item.product.gross, text(product, 'vProd'));
  addTextMismatch(mismatches, `${field}.prod.cEAN`, item.product.gtin, text(product, 'cEAN'));
  addTextMismatch(mismatches, `${field}.prod.cEANTrib`, item.product.gtin, text(product, 'cEANTrib'));
  addTextMismatch(mismatches, `${field}.prod.uTrib`, item.classification.unit, text(product, 'uTrib'));
  addNumberMismatch(mismatches, `${field}.prod.qTrib`, item.product.quantity, text(product, 'qTrib'), 0.00005);
  addNumberMismatch(mismatches, `${field}.prod.vUnTrib`, item.product.unitValue, text(product, 'vUnTrib'), 0.00005);
  addOptionalTextMismatch(mismatches, `${field}.prod.vFrete`, item.product.freight ? item.product.freight.toFixed(2) : undefined, text(product, 'vFrete'));
  addOptionalTextMismatch(mismatches, `${field}.prod.vSeg`, item.product.insurance ? item.product.insurance.toFixed(2) : undefined, text(product, 'vSeg'));
  addOptionalTextMismatch(mismatches, `${field}.prod.vDesc`, item.product.discount ? item.product.discount.toFixed(2) : undefined, text(product, 'vDesc'));
  addOptionalTextMismatch(mismatches, `${field}.prod.vOutro`, item.product.otherExpenses ? item.product.otherExpenses.toFixed(2) : undefined, text(product, 'vOutro'));
  addTextMismatch(mismatches, `${field}.prod.indTot`, '1', text(product, 'indTot'));
  const icmsGroup = children(child(taxes, 'ICMS'))[0] || null;
  addTextMismatch(mismatches, `${field}.imposto.ICMS.orig`, item.classification.origin, text(icmsGroup, 'orig'));

  const expectedTaxGroups = new Set(item.taxes.map((tax) => tax.group));
  const actualTaxGroups = children(taxes).map(localName).filter((name) => name !== 'vTotTrib');
  for (const name of ['ICMS', 'IPI', 'PIS', 'COFINS']) {
    const expected = expectedTaxGroups.has(name as DeterminedTaxGroup['group']);
    const actualGroup = child(taxes, name);
    if (expected !== Boolean(actualGroup))
      mismatches.push({
        field: `${field}.imposto.${name}`,
        expected: expected ? 'presente' : 'ausente',
        actual: actualGroup ? 'presente' : 'ausente',
      });
  }
  for (const tax of item.taxes) compareTaxGroup(mismatches, n, tax, taxes);
  for (const extra of actualTaxGroups) {
    if (!expectedTaxGroups.has(extra as DeterminedTaxGroup['group']))
      mismatches.push({
        field: `${field}.imposto.${extra}`,
        expected: '(ausente)',
        actual: '(presente)',
      });
  }
}
