import { supabase } from '../../supabaseConfig';
import { isValidUuid } from '../../shared/uuidUtils';
import { InboundInvoice } from '../types/inboundNfeTypes';
import { getLocalInvoices, saveLocalInvoices, isSampleInvoice } from './inboundInvoicesCache';
import { parseInboundNfeXml } from '../utils/inboundXmlParser';
import { normalizeFiscalIdentifier } from '../../../../../../shared-utils/fiscalIdentifiers';
import { normalizeInvoiceItem } from './inboundInvoicesMapper';
import {
  assertInboundInvoiceRecipientMatchesCompany,
  getInboundInvoiceRecipientGuardError,
} from '../../../../../../shared-utils/inboundInvoiceRecipient';
import {
  collectInboundInvoiceVariationIds,
  reconcileInboundInvoiceVariationReferences,
} from '../../../../../../shared-utils/inboundInvoiceVariationReferences';
import { getSettings } from '../../settingsService';
import { findInboundInvoiceSupplier } from './inboundInvoiceSupplierLookupService';
import { isSalvadosOnlySupplier } from '../../../../../../shared-utils/productSupplierStockOrigin';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../shared-utils/inboundInvoiceSupplierRules';
import { applyReusedInboundInvoiceLinks, reusePendingInboundInvoiceLinks } from '../../../../../../shared-utils/inboundInvoiceLinkReuse';
import { checkInboundInvoiceKeyExists } from './inboundInvoicesQueryService';

export class InboundInvoiceXmlAlreadyRegisteredError extends Error {
  constructor(readonly invoice: InboundInvoice) {
    super('Esta NF-e já está cadastrada com este mesmo XML.');
    this.name = 'InboundInvoiceXmlAlreadyRegisteredError';
  }
}

export class InboundInvoiceXmlReplacementConfirmationRequiredError extends Error {
  constructor(
    readonly existingInvoice: InboundInvoice,
    readonly incomingInvoice: InboundInvoice
  ) {
    super('Esta NF-e já está cadastrada, mas o XML é diferente. Confirme se deseja substituir.');
    this.name = 'InboundInvoiceXmlReplacementConfirmationRequiredError';
  }
}

export const reuseSavedInboundInvoiceLinks = async (invoice: InboundInvoice, includeRelated = false): Promise<InboundInvoice> => {
  if (!isValidUuid(invoice.id)) return invoice;
  const reuse = await reusePendingInboundInvoiceLinks(supabase, invoice.id, includeRelated);
  if (!reuse) return invoice;
  return {
    ...invoice,
    supplierId: reuse.supplierId,
    items: applyReusedInboundInvoiceLinks(invoice.items, reuse),
  };
};

export const deleteInboundInvoice = async (_invoiceIdOrKey: string): Promise<void> => {
  throw new Error('Notas fiscais de entrada não podem ser excluídas.');
};

const reconcileInvoiceItemVariationReferences = async (
  invoiceId: string,
  items: InboundInvoice['items']
) => {
  if (!items?.length) return items || [];
  const variationIds = collectInboundInvoiceVariationIds(items);
  if (!variationIds.length) return items;

  const { data: normalizedItems, error: normalizedItemsError } = await supabase
    .from('inbound_invoice_items')
    .select('item_number, product_id, variation_id, raw_item')
    .eq('invoice_id', invoiceId);
  if (normalizedItemsError) throw normalizedItemsError;

  const queryableIds = variationIds.filter(isValidUuid);
  const validVariationIds = new Set<string>();
  if (queryableIds.length) {
    const { data: variations, error: variationsError } = await supabase
      .from('product_variations')
      .select('id')
      .in('id', queryableIds);
    if (variationsError) throw variationsError;
    for (const variation of variations || []) {
      if (variation?.id) validVariationIds.add(String(variation.id));
    }
  }

  return reconcileInboundInvoiceVariationReferences(
    items,
    normalizedItems || [],
    validVariationIds
  );
};

export const saveInboundInvoice = async (invoice: InboundInvoice, options: {
  requireConfirmation?: boolean;
  replaceItems?: boolean;
  mappingOnly?: boolean;
  reuseLinks?: boolean;
  assertCurrent?: () => void;
} = {}): Promise<InboundInvoice> => {
  if (isSampleInvoice(invoice)) {
    if (options.requireConfirmation) throw new Error('Não é possível gravar alterações na nota demonstrativa.');
    return invoice;
  }
  if (options.mappingOnly && !options.requireConfirmation) {
    throw new Error('A gravação parcial dos vínculos exige confirmação do servidor.');
  }
  if (options.replaceItems && (!options.requireConfirmation || options.mappingOnly)) {
    throw new Error('A substituição integral dos itens exige confirmação explícita da nota.');
  }
  if (options.mappingOnly && !isValidUuid(invoice.id)) {
    throw new Error('Não foi possível identificar a nota salva para atualizar os vínculos.');
  }
  assertInboundInvoiceRecipientMatchesCompany(invoice.recipientCnpj, getSettings().companyCnpj);
  options.assertCurrent?.();
  const accessKey = normalizeFiscalIdentifier(invoice.nfeKey);
  const validId = isValidUuid(invoice.id) ? invoice.id : crypto.randomUUID();
  let invoiceToSave: InboundInvoice = { ...invoice, id: validId, nfeKey: accessKey };
  const local = getLocalInvoices().filter((inv) => !isSampleInvoice(inv));
  const existingIndex = accessKey
    ? local.findIndex((inv) => normalizeFiscalIdentifier(inv.nfeKey) === accessKey)
    : local.findIndex((inv) => inv.id === validId);
  if (existingIndex >= 0) {
    local[existingIndex] = invoiceToSave;
  } else {
    local.unshift(invoiceToSave);
  }
  try {
    if (options.requireConfirmation && !options.mappingOnly && !options.replaceItems) {
      invoiceToSave = {
        ...invoiceToSave,
        items: await reconcileInvoiceItemVariationReferences(validId, invoiceToSave.items || []),
      };
      if (existingIndex >= 0) {
        local[existingIndex] = invoiceToSave;
      } else {
        local[0] = invoiceToSave;
      }
      options.assertCurrent?.();
    }

    const payload: Record<string, any> = {
      id: validId,
      chave_acesso: accessKey || null,
      numero_nfe: Number((invoice.nfeNumber || '').replace(/\D/g, '')) || 0,
      serie: invoice.series || '1',
      data_emissao: invoice.issuedAt || new Date().toISOString(),
      emitente_cnpj: invoice.emitterCnpj || '',
      emitente_nome: invoice.emitterName || '',
      emitente_fantasia: invoice.emitterTradeName || null,
      emitente_ie: invoice.emitterIe || null,
      emitente_endereco: invoice.emitterAddress || {},
      supplier_id: invoice.supplierId || null,
      destinatario_cnpj: invoice.recipientCnpj || '',
      destinatario_nome: invoice.recipientName || '',
      valor_produtos: invoice.totalProducts || 0,
      valor_frete: invoice.totalFreight || 0,
      valor_ipi: invoice.totalIpi || 0,
      valor_desconto: invoice.totalDiscount || 0,
      valor_seguro: invoice.totalInsurance || 0,
      outras_despesas: invoice.totalOtherExpenses || 0,
      valor_icms: invoice.totalIcms || 0,
      valor_icms_st: invoice.totalIcmsSt || 0,
      data_saida_entrada: invoice.entryExitAt || null,
      natureza_operacao: invoice.operationNature || null,
      modelo: invoice.model || null,
      ambiente: invoice.environment || null,
      protocolo: invoice.protocol || null,
      informacoes_adicionais: invoice.additionalInfo || null,
      documento_original_path: invoice.originalDocumentPath || null,
      documento_original_mime: invoice.originalDocumentMime || null,
      origem_importacao: invoice.originalDocumentPath ? 'documento' : 'xml',
      extraction_warnings: invoice.extractionWarnings || [],
      extraction_confidence: invoice.extractionConfidence || {},
      extraction_status: invoice.extractionStatus || 'completed',
      extraction_processed_at: invoice.processedAt || null,
      extraction_ai_model: invoice.aiModel || null,
      raw_extraction: invoice.rawExtraction || null,
      valor_total: invoice.totalInvoice || 0,
      status_recebimento:
        invoice.status === 'received'
          ? 'recebida'
          : invoice.status === 'manifested'
            ? 'manifestada'
            : 'pendente',
      receipt_id: invoice.receiptId || null,
      xml_conteudo: invoice.rawXml || null,
      itens: invoiceToSave.items || [],
      updated_at: new Date().toISOString(),
    };

    const onConflict = accessKey.length === 44 ? 'chave_acesso' : 'id';
    if (options.mappingOnly) {
      const { data: existingHeader, error: existingHeaderError } = await supabase
        .from('inbound_invoices')
        .select('id, supplier_id, status_recebimento')
        .eq('id', validId)
        .maybeSingle();
      if (existingHeaderError) throw existingHeaderError;
      if (!existingHeader) throw new Error('A nota fiscal não está mais disponível para editar o fornecedor.');
      const isReceived = ['recebida', 'received'].includes(String(existingHeader.status_recebimento || '').toLocaleLowerCase('pt-BR'));
      if (isReceived && (existingHeader.supplier_id || undefined) !== (invoice.supplierId || undefined)) {
        throw new Error('O fornecedor não pode ser alterado depois que a nota foi recebida.');
      }
    }

    const headerWrite = options.mappingOnly
      ? supabase
          .from('inbound_invoices')
          .update({ supplier_id: payload.supplier_id, updated_at: payload.updated_at })
          .eq('id', validId)
      : supabase.from('inbound_invoices').upsert(payload, { onConflict });
    const header = options.requireConfirmation
      ? await headerWrite.select(options.mappingOnly ? 'id,supplier_id' : 'id,supplier_id,itens').single()
      : await headerWrite;
    options.assertCurrent?.();
    const { error } = header;
    if (error) {
      const recipientError = getInboundInvoiceRecipientGuardError(error.message);
      if (recipientError) throw new Error(recipientError);
    }
    if (options.requireConfirmation) {
        if (error) throw error;
        const row = header.data;
        const canonical = (value: unknown) => JSON.stringify(value, (_key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
          ? Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]])) : entry);
        if (!row || row.id !== validId || (row.supplier_id || undefined) !== (invoice.supplierId || undefined) || (!options.mappingOnly && canonical(row.itens) !== canonical(invoiceToSave.items))) {
          throw new Error(options.mappingOnly
            ? 'A alteração do fornecedor não foi confirmada pelo servidor.'
            : 'A gravação dos itens da nota não foi confirmada pelo servidor.');
        }
    }
    if (error) {
      console.warn('Alerta upsert Supabase:', error);
    } else if (!options.mappingOnly && Array.isArray(invoiceToSave.items) && invoiceToSave.items.length > 0) {
      // Sincronizar itens na tabela normalizada inbound_invoice_items
      try {
        const itemRows = invoiceToSave.items.map((item, idx) => {
          const normalized = normalizeInvoiceItem(item, idx);
          return {
            invoice_id: validId,
            item_number: Number(normalized.itemNumber) || idx + 1,
            product_code: String(normalized.productCode || ''),
            product_description: String(normalized.productDescription || 'Item sem descrição'),
            ean: normalized.ean || null,
            ncm: normalized.ncm || null,
            cest: normalized.cest || null,
            cfop: normalized.cfop || null,
            unit: normalized.unit || 'UN',
            quantity: Number(normalized.quantity) || 0,
            unit_cost: Number(normalized.unitCost) || 0,
            total_cost: Number(normalized.totalCost) || 0,
            ipi_percent: Number(normalized.ipiPercent) || 0,
            ipi_value: Number(normalized.ipiValue) || 0,
            icms_percent: Number(normalized.icmsPercent) || 0,
            icms_value: Number(normalized.icmsValue) || 0,
            icms_base_value: Number(normalized.icmsBaseValue) || 0,
            icms_st_percent: Number(normalized.icmsStPercent) || 0,
            icms_st_value: Number(normalized.icmsStValue) || 0,
            icms_st_base_value: Number(normalized.icmsStBaseValue) || 0,
            freight_value: Number(normalized.freightValue) || 0,
            insurance_value: Number(normalized.insuranceValue) || 0,
            discount_value: Number(normalized.discountValue) || 0,
            other_expenses_value: Number(normalized.otherExpensesValue) || 0,
            product_id: normalized.matchedProductId || null,
            variation_id: normalized.matchedVariationId || null,
            raw_item: { ...item, ...normalized },
          };
        });
        options.assertCurrent?.();
        const itemWrite = supabase
          .from('inbound_invoice_items')
          .upsert(itemRows, { onConflict: 'invoice_id,item_number' });
        const itemResult = options.requireConfirmation ? await itemWrite.select('invoice_id,item_number') : await itemWrite;
        options.assertCurrent?.();
        if (options.requireConfirmation && (itemResult.error || !Array.isArray(itemResult.data) || itemResult.data.length !== itemRows.length ||
          itemRows.some((expected) => !itemResult.data?.some((row) => row.invoice_id === validId && row.item_number === expected.item_number)))) {
          throw itemResult.error || new Error('A gravação dos itens da nota não foi confirmada pelo servidor.');
        }
        if (options.replaceItems) {
          options.assertCurrent?.();
          let staleItemsDelete = supabase
            .from('inbound_invoice_items')
            .delete()
            .eq('invoice_id', validId);
          const itemNumbers = [...new Set(itemRows.map((row) => row.item_number))];
          if (itemNumbers.length) {
            staleItemsDelete = staleItemsDelete.not('item_number', 'in', `(${itemNumbers.join(',')})`);
          }
          const { error: staleItemsError } = await staleItemsDelete;
          if (staleItemsError) throw staleItemsError;
          options.assertCurrent?.();

          const { data: savedItemNumbers, error: savedItemNumbersError } = await supabase
            .from('inbound_invoice_items')
            .select('item_number')
            .eq('invoice_id', validId);
          if (savedItemNumbersError) throw savedItemNumbersError;
          const savedNumbers = (savedItemNumbers || []).map((row) => Number(row.item_number)).sort((a, b) => a - b);
          const expectedNumbers = [...itemNumbers].sort((a, b) => a - b);
          if (
            savedNumbers.length !== expectedNumbers.length ||
            savedNumbers.some((number, index) => number !== expectedNumbers[index])
          ) {
            throw new Error('A substituição integral dos itens da nota não foi confirmada pelo servidor.');
          }
        }
      } catch (itemErr) {
        if (options.requireConfirmation) throw itemErr;
        console.warn('Alerta ao persistir itens normalizados em inbound_invoice_items:', itemErr);
      }
    }
    if (!error && (options.reuseLinks || (options.mappingOnly && invoiceToSave.supplierId))) {
      invoiceToSave = await reuseSavedInboundInvoiceLinks(invoiceToSave, options.mappingOnly)
        .catch((reuseError: unknown) => {
          console.warn('[NF de entrada] Não foi possível consultar vínculos globais.', reuseError);
          return invoiceToSave;
        });
      local[existingIndex >= 0 ? existingIndex : 0] = invoiceToSave;
    }
  } catch (err) {
    const recipientError = getInboundInvoiceRecipientGuardError(
      err instanceof Error ? err.message : (err as { message?: unknown })?.message
    );
    if (recipientError) throw new Error(recipientError);
    if (options.requireConfirmation) throw err;
    console.warn('Erro ao salvar no Supabase, mantido em cache local:', err);
  }

  if (!options.requireConfirmation) saveLocalInvoices(local);

  if (options.requireConfirmation) {
    options.assertCurrent?.();
    // Merge against the latest cache, so other invoices loaded during the request survive.
    const latest = getLocalInvoices().filter((current) => !isSampleInvoice(current) && current.id !== validId && (!accessKey || normalizeFiscalIdentifier(current.nfeKey) !== accessKey));
    saveLocalInvoices([invoiceToSave, ...latest]);
  }

  return invoiceToSave;
};

export const importInboundInvoiceXml = async (
  xmlString: string,
  options: { confirmedExistingInvoice?: InboundInvoice } = {}
): Promise<InboundInvoice> => {
  const parsed = parseInboundNfeXml(xmlString);
  assertInboundInvoiceRecipientMatchesCompany(parsed.recipientCnpj, getSettings().companyCnpj);
  const existing = await checkInboundInvoiceKeyExists(parsed.nfeKey);
  let invoice = parsed;
  let isReplacingExisting = false;
  if (!existing && options.confirmedExistingInvoice) {
    throw new Error('A nota cadastrada não está mais disponível. Importe o XML novamente para conferir a situação atual.');
  }
  if (existing) {
    const hasExactSameXml =
      typeof existing.rawXml === 'string' &&
      typeof parsed.rawXml === 'string' &&
      existing.rawXml === parsed.rawXml;
    if (hasExactSameXml) throw new InboundInvoiceXmlAlreadyRegisteredError(existing);

    const confirmed = options.confirmedExistingInvoice;
    if (!confirmed || confirmed.id !== existing.id || confirmed.rawXml !== existing.rawXml) {
      throw new InboundInvoiceXmlReplacementConfirmationRequiredError(existing, parsed);
    }

    const existingEmitter = normalizeFiscalIdentifier(existing.emitterCnpj);
    const incomingEmitter = normalizeFiscalIdentifier(parsed.emitterCnpj);
    const sameEmitter = Boolean(existingEmitter && existingEmitter === incomingEmitter);
    invoice = {
      ...parsed,
      id: existing.id,
      status: existing.status,
      receiptId: existing.receiptId,
      receivedAt: existing.receivedAt,
      createdAt: existing.createdAt,
      ...(sameEmitter && existing.supplierId ? { supplierId: existing.supplierId } : {}),
      ...(sameEmitter && existing.supplierStockOrigins
        ? { supplierStockOrigins: existing.supplierStockOrigins }
        : {}),
    };
    isReplacingExisting = true;
  }
  if (!invoice.supplierId) {
    try {
      const supplier = await findInboundInvoiceSupplier(
        invoice.emitterName, invoice.emitterCnpj, invoice.environment, invoice.nfeKey
      );
      if (supplier) {
        const supplierStockOrigins = supplier.stockOrigins || invoice.supplierStockOrigins;
        invoice = {
          ...invoice,
          supplierId: supplier.id,
          supplierStockOrigins,
          items: isSalvadosOnlySupplier(supplierStockOrigins)
            ? markInboundInvoiceItemsNotApplicable(invoice.items)
            : invoice.items,
        };
      }
    } catch (error) {
      console.warn('[importInboundInvoiceXml] Não foi possível localizar o fornecedor; a NF será salva sem associação.', error);
    }
  }
  return saveInboundInvoice(invoice, {
    requireConfirmation: isReplacingExisting,
    replaceItems: isReplacingExisting,
    reuseLinks: !isReplacingExisting,
  });
};

export const markInvoiceAsReceived = async (nfeKey: string, receiptId: string): Promise<void> => {
  const local = getLocalInvoices();
  const invoice = local.find((inv) => normalizeFiscalIdentifier(inv.nfeKey) === normalizeFiscalIdentifier(nfeKey));
  if (invoice) {
    const { data, error } = await supabase.rpc('link_received_goods_receipt_to_invoice', {
      p_invoice_id: invoice.id,
      p_receipt_id: receiptId,
    });
    if (error || data !== true) throw new Error('A entrada foi registrada, mas não foi possível atualizar o vínculo da nota.');
    invoice.status = 'received';
    invoice.receiptId = receiptId;
    invoice.receivedAt = new Date().toISOString();
    saveLocalInvoices(local);
  }
};
