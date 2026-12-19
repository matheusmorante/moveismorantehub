import { getHomologationRecipientName } from '../../shared-utils/fiscalDocumentModel';
import { assertFiscalDocumentMatchesCommercialSnapshot } from './fiscalCommercialSnapshotAudit';
import type { FiscalDocument, FiscalSnapshotCandidate } from './fiscalSnapshot';
import {
  allDescendants,
  child,
  childElements,
  children,
  createStrictXmlParser,
  text,
} from './fiscalXmlAuditDom';
import {
  FiscalXmlAuditError,
  addNumberMismatch,
  addOptionalTextMismatch,
  addTextMismatch,
  normalizeTaxId,
} from './fiscalXmlAuditHelpers';
import type { FiscalXmlAuditMismatch } from './fiscalXmlAuditHelpers';
import { compareAddress, compareItem } from './fiscalXmlAuditItemComparison';
import { assertNfeSignature } from './fiscalXmlSignatureAudit';

export { FiscalXmlAuditError };
export type { FiscalXmlAuditMismatch };
export { assertFiscalDocumentMatchesCommercialSnapshot };
export { fiscalPreviewFingerprint } from './fiscalPreviewFingerprint';
export { assertNfeSignature };

/** Compares every business and fiscal XML value with the immutable resolved snapshot and verifies XMLDSig. */
export function assertSignedFiscalXmlMatchesSnapshot(
  snapshot: FiscalSnapshotCandidate,
  document: FiscalDocument,
  xml: string,
  identity: { series: string | number; number: number; accessKey: string; issuedAt: string },
  expectedCertificatePem?: string
): void {
  assertFiscalDocumentMatchesCommercialSnapshot(snapshot, document);
  assertNfeSignature(xml, expectedCertificatePem);

  const parseErrors: string[] = [];
  const parsed = createStrictXmlParser(parseErrors).parseFromString(xml, 'application/xml');
  if (parseErrors.length || !parsed.documentElement)
    throw new Error(`XML fiscal inválido: ${parseErrors.join('; ') || 'raiz ausente'}`);
  const infNfes = allDescendants(parsed.documentElement, 'infNFe');
  if (infNfes.length !== 1) throw new Error('XML fiscal precisa conter um único infNFe.');
  const infNfe = infNfes[0];
  const ide = child(infNfe, 'ide');
  const issuer = child(infNfe, 'emit');
  const recipient = child(infNfe, 'dest');
  const totals = child(child(infNfe, 'total'), 'ICMSTot');
  const mismatches: FiscalXmlAuditMismatch[] = [];

  addTextMismatch(mismatches, 'infNFe.Id', `NFe${identity.accessKey}`, infNfe.getAttribute('Id') || '');
  addTextMismatch(mismatches, 'ide.cUF', '41', text(ide, 'cUF'));
  addTextMismatch(mismatches, 'ide.cNF', identity.accessKey.slice(35, 43), text(ide, 'cNF'));
  addTextMismatch(mismatches, 'ide.mod', document.model, text(ide, 'mod'));
  addTextMismatch(mismatches, 'ide.tpAmb', String(document.environment), text(ide, 'tpAmb'));
  addTextMismatch(mismatches, 'ide.serie', String(identity.series), text(ide, 'serie'));
  addTextMismatch(mismatches, 'ide.nNF', String(identity.number), text(ide, 'nNF'));
  addTextMismatch(mismatches, 'ide.dhEmi', identity.issuedAt, text(ide, 'dhEmi'));
  addTextMismatch(mismatches, 'ide.tpNF', document.operation.direction === 'outbound' ? '1' : '0', text(ide, 'tpNF'));
  addTextMismatch(mismatches, 'ide.finNFe', document.operation.purpose, text(ide, 'finNFe'));
  addTextMismatch(mismatches, 'ide.idDest', document.operation.destination, text(ide, 'idDest'));
  addTextMismatch(mismatches, 'ide.indFinal', document.operation.finalConsumer, text(ide, 'indFinal'));
  addTextMismatch(mismatches, 'ide.indPres', document.operation.presence, text(ide, 'indPres'));
  addTextMismatch(mismatches, 'ide.natOp', document.operation.natureOfOperation, text(ide, 'natOp'));
  addTextMismatch(mismatches, 'ide.cMunFG', document.issuer.municipalityCode, text(ide, 'cMunFG'));
  addTextMismatch(mismatches, 'ide.tpImp', document.model === '65' ? '4' : '1', text(ide, 'tpImp'));
  addTextMismatch(mismatches, 'ide.tpEmis', '1', text(ide, 'tpEmis'));
  addTextMismatch(mismatches, 'ide.cDV', identity.accessKey[43], text(ide, 'cDV'));
  addTextMismatch(mismatches, 'ide.procEmi', '0', text(ide, 'procEmi'));
  addTextMismatch(mismatches, 'ide.verProc', 'MoranteHub_1.0', text(ide, 'verProc'));

  addTextMismatch(mismatches, 'emit.CNPJ', document.issuer.cnpj, text(issuer, 'CNPJ'), normalizeTaxId);
  addTextMismatch(mismatches, 'emit.xNome', document.issuer.name, text(issuer, 'xNome'));
  addTextMismatch(mismatches, 'emit.IE', document.issuer.ie, text(issuer, 'IE'), normalizeTaxId);
  addTextMismatch(mismatches, 'emit.CRT', document.issuer.crt, text(issuer, 'CRT'));
  compareAddress(mismatches, 'emit.enderEmit', child(issuer, 'enderEmit'), document.issuer.address);

  const recipientTaxId = normalizeTaxId(document.recipient.cpfCnpj);
  const actualRecipientTaxId = normalizeTaxId(text(recipient, 'CNPJ') || text(recipient, 'CPF'));
  const recipientExpected = document.model !== '65' || Boolean(recipientTaxId);
  if (!recipientExpected && recipient)
    mismatches.push({ field: 'dest', expected: '(ausente)', actual: '(presente)' });
  if (recipientExpected && !recipient)
    mismatches.push({ field: 'dest', expected: '(presente)', actual: '(ausente)' });
  if (recipientExpected) {
    const expectedRecipientTag = recipientTaxId
      ? recipientTaxId.length === 11
        ? 'CPF'
        : 'CNPJ'
      : '';
    const actualRecipientTag = text(recipient, 'CNPJ')
      ? 'CNPJ'
      : text(recipient, 'CPF')
        ? 'CPF'
        : '';
    addTextMismatch(mismatches, 'dest.tipoDocumento', expectedRecipientTag, actualRecipientTag);
    addTextMismatch(mismatches, 'dest.CNPJ/CPF', recipientTaxId, actualRecipientTaxId);
    addTextMismatch(
      mismatches,
      'dest.xNome',
      getHomologationRecipientName({
        model: document.model,
        environment: document.environment,
        recipientName: document.recipient.name,
      }),
      text(recipient, 'xNome')
    );
    addTextMismatch(mismatches, 'dest.indIEDest', document.model === '65' ? '9' : document.recipient.ieIndicator, text(recipient, 'indIEDest'));
    addOptionalTextMismatch(
      mismatches,
      'dest.IE',
      document.model === '65' || document.recipient.ieIndicator === '2' ? undefined : document.recipient.ie,
      text(recipient, 'IE')
    );
    compareAddress(mismatches, 'dest.enderDest', child(recipient, 'enderDest'), document.recipient.address);
  }

  const transport = child(infNfe, 'transp');
  addTextMismatch(mismatches, 'transp.modFrete', document.operation.freightMode, text(transport, 'modFrete'));
  const transporter = document.operation.transporter;
  const actualTransporter = child(transport, 'transporta');
  const emptyHomeDeliveryGroup =
    document.model === '65' && document.operation.presence === '4' && actualTransporter && !children(actualTransporter).length;
  if (!transporter && actualTransporter && !emptyHomeDeliveryGroup)
    mismatches.push({ field: 'transp.transporta', expected: '(ausente)', actual: '(presente)' });
  if (transporter) {
    const expectedDocumentTag = transporter.cnpj ? 'CNPJ' : 'CPF';
    const actualDocumentTag = text(actualTransporter, 'CNPJ')
      ? 'CNPJ'
      : text(actualTransporter, 'CPF')
        ? 'CPF'
        : '';
    addTextMismatch(mismatches, 'transp.transporta.tipoDocumento', expectedDocumentTag, actualDocumentTag);
    addOptionalTextMismatch(
      mismatches,
      `transp.transporta.${expectedDocumentTag === 'CNPJ' ? 'CPF' : 'CNPJ'}`,
      undefined,
      text(actualTransporter, expectedDocumentTag === 'CNPJ' ? 'CPF' : 'CNPJ')
    );
    addTextMismatch(mismatches, 'transp.transporta.CNPJ/CPF', transporter.cnpj || transporter.cpf || '', text(actualTransporter, 'CNPJ') || text(actualTransporter, 'CPF'), normalizeTaxId);
    addTextMismatch(mismatches, 'transp.transporta.xNome', transporter.name, text(actualTransporter, 'xNome'));
    addOptionalTextMismatch(mismatches, 'transp.transporta.IE', transporter.ie, text(actualTransporter, 'IE'));
    addOptionalTextMismatch(mismatches, 'transp.transporta.xEnder', transporter.address, text(actualTransporter, 'xEnder'));
    addOptionalTextMismatch(mismatches, 'transp.transporta.xMun', transporter.city, text(actualTransporter, 'xMun'));
    addOptionalTextMismatch(mismatches, 'transp.transporta.UF', transporter.uf, text(actualTransporter, 'UF'));
  }

  const details = childElements(infNfe, 'det');
  if (details.length !== document.items.length)
    mismatches.push({ field: 'infNFe.det.count', expected: document.items.length, actual: details.length });
  document.items.forEach((item, index) => {
    const detail = details[index];
    if (detail) compareItem(mismatches, item, detail, document.environment, document.model);
  });

  const totalFields = [
    ['vBC', document.totals.icmsBase],
    ['vICMS', document.totals.icms],
    ['vICMSDeson', document.totals.icmsExempt],
    ['vFCP', document.totals.fcp],
    ['vBCST', document.totals.icmsStBase],
    ['vST', document.totals.icmsSt],
    ['vFCPST', document.totals.fcpSt],
    ['vFCPSTRet', document.totals.fcpStRetained],
    ['vProd', document.totals.products],
    ['vFrete', document.totals.freight],
    ['vSeg', document.totals.insurance],
    ['vDesc', document.totals.discount],
    ['vII', document.totals.ii],
    ['vIPI', document.totals.ipi],
    ['vIPIDevol', document.totals.ipiReturned],
    ['vPIS', document.totals.pis],
    ['vCOFINS', document.totals.cofins],
    ['vOutro', document.totals.otherExpenses],
    ['vNF', document.totals.invoice],
  ] as const;
  for (const [xmlName, expected] of totalFields)
    addNumberMismatch(mismatches, `total.ICMSTot.${xmlName}`, expected, text(totals, xmlName));

  addTextMismatch(
    mismatches,
    'infAdic.infCpl',
    document.additionalInformation || '',
    text(child(infNfe, 'infAdic'), 'infCpl')
  );

  const paymentDetails = childElements(child(infNfe, 'pag'), 'detPag');
  if (paymentDetails.length !== document.payments.length)
    mismatches.push({ field: 'pag.detPag.count', expected: document.payments.length, actual: paymentDetails.length });
  document.payments.forEach((payment, index) => {
    const actual = paymentDetails[index];
    if (!actual) return;
    const prefix = `pag.detPag[${index + 1}]`;
    addOptionalTextMismatch(mismatches, `${prefix}.indPag`, payment.paymentIndicator, text(actual, 'indPag'));
    addTextMismatch(mismatches, `${prefix}.tPag`, payment.methodCode, text(actual, 'tPag'));
    addOptionalTextMismatch(mismatches, `${prefix}.xPag`, payment.methodCode === '99' ? payment.description : undefined, text(actual, 'xPag'));
    addNumberMismatch(mismatches, `${prefix}.vPag`, payment.amount, text(actual, 'vPag'));
    addOptionalTextMismatch(mismatches, `${prefix}.dPag`, payment.paymentDate, text(actual, 'dPag'));
    const expectedCard = payment.card;
    const actualCard = child(actual, 'card');
    if (!expectedCard && actualCard)
      mismatches.push({ field: `${prefix}.card`, expected: '(ausente)', actual: '(presente)' });
    if (expectedCard) {
      addTextMismatch(mismatches, `${prefix}.card.tpIntegra`, expectedCard.integrationType, text(actualCard, 'tpIntegra'));
      addOptionalTextMismatch(mismatches, `${prefix}.card.CNPJ`, expectedCard.acquirerCnpj, text(actualCard, 'CNPJ'));
      addOptionalTextMismatch(mismatches, `${prefix}.card.tBand`, expectedCard.brand, text(actualCard, 'tBand'));
      addOptionalTextMismatch(mismatches, `${prefix}.card.cAut`, expectedCard.authorization, text(actualCard, 'cAut'));
    }
  });
  if (document.totals.change > 0)
    addNumberMismatch(mismatches, 'pag.vTroco', document.totals.change, text(child(infNfe, 'pag'), 'vTroco'));
  else addOptionalTextMismatch(mismatches, 'pag.vTroco', undefined, text(child(infNfe, 'pag'), 'vTroco'));

  const expectedInstallments = document.model === '55' ? document.billingInstallments || [] : [];
  const actualInstallments = childElements(child(infNfe, 'cobr'), 'dup');
  if (actualInstallments.length !== expectedInstallments.length)
    mismatches.push({
      field: 'cobr.dup.count',
      expected: expectedInstallments.length,
      actual: actualInstallments.length,
    });
  expectedInstallments.forEach((installment, index) => {
    const actual = actualInstallments[index];
    if (!actual) return;
    const prefix = `cobr.dup[${index + 1}]`;
    addTextMismatch(mismatches, `${prefix}.nDup`, installment.number, text(actual, 'nDup'));
    addOptionalTextMismatch(mismatches, `${prefix}.dVenc`, installment.dueDate, text(actual, 'dVenc'));
    addNumberMismatch(mismatches, `${prefix}.vDup`, installment.amount, text(actual, 'vDup'));
  });

  const expectedReferences =
    snapshot.order.data.referencedAccessKeys && Array.isArray(snapshot.order.data.referencedAccessKeys)
      ? snapshot.order.data.referencedAccessKeys.map(String)
      : [];
  const actualReferences = allDescendants(infNfe, 'refNFe').map((node) => node.textContent?.trim() || '');
  for (const expected of expectedReferences) {
    if (!actualReferences.includes(expected))
      mismatches.push({ field: 'ide.NFref.refNFe', expected, actual: actualReferences.join(', ') || '(ausente)' });
  }
  for (const actual of actualReferences) {
    if (!expectedReferences.includes(actual))
      mismatches.push({ field: 'ide.NFref.refNFe', expected: '(ausente)', actual });
  }

  if (document.model === '65') {
    const supplemental = child(parsed.documentElement, 'infNFeSupl');
    const expectedQrCode = `http://www.fazenda.pr.gov.br/nfce/qrcode?p=${identity.accessKey}|3|${document.environment}`;
    addTextMismatch(mismatches, 'infNFeSupl.qrCode', expectedQrCode, text(supplemental, 'qrCode'));
    addTextMismatch(mismatches, 'infNFeSupl.urlChave', 'http://www.fazenda.pr.gov.br/nfce/consulta', text(supplemental, 'urlChave'));
  } else if (child(parsed.documentElement, 'infNFeSupl')) {
    mismatches.push({ field: 'infNFeSupl', expected: '(ausente)', actual: '(presente)' });
  }

  if (mismatches.length) throw new FiscalXmlAuditError(mismatches);
}
