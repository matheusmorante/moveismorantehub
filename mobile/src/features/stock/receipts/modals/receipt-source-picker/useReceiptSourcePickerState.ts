import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import type { DocumentPickerAsset } from 'expo-document-picker';
import { normalizeFiscalIdentifier } from '../../../../../../../shared-utils/fiscalIdentifiers';
import { receiptSourceSearchSchema } from '../../../../../../../shared-utils/receiptFormSchemas';
import { invoiceListFormSchema } from '../../../../../../../shared-utils/listingFormSchemas';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { flattenFormErrors, useZodForm } from '../../../../../hooks/useZodForm';
import { fetchReceiptInvoiceSources } from '../../../../../services/stock/stockReceiptsService';
import * as stockService from '../../../../../services/stockService';
import type { Invoice, InvoiceDateFilter } from '../../../types/stock.types';
import { fetchMobilePurchases, type MobilePurchase } from '../../../purchases/mobilePurchaseService';
import { extractNfeAccessKey } from '../../../invoices/utils/accessKey';
import { getDefaultInvoiceDateFilter } from '../../../invoices/utils/invoiceList';
import { invoiceReason, isInvoiceXmlIncomplete } from '../receiptInvoiceEligibility';

export type ReceiptSourceRow =
  | { kind: 'invoice'; value: Invoice }
  | { kind: 'purchase'; value: MobilePurchase };

interface UseReceiptSourcePickerStateParams {
  kind: 'invoice' | 'purchase';
  onSelectInvoice: (invoice: Invoice) => Promise<void>;
  onSelectPurchase: (purchase: MobilePurchase) => void | Promise<void>;
}

/** Gerencia busca/filtros (RHF + Zod), paginação, importação XML e seleção da origem do recebimento. */
export function useReceiptSourcePickerState({
  kind,
  onSelectInvoice,
  onSelectPurchase,
}: UseReceiptSourcePickerStateParams) {
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [debouncedInvoiceSearch, setDebouncedInvoiceSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ReceiptSourceRow[]>([]);
  const [count, setCount] = useState(0);
  const [mappingInvoice, setMappingInvoice] = useState<Invoice | null>(null);
  const [summaryInvoiceForXmlImport, setSummaryInvoiceForXmlImport] = useState<Invoice | null>(
    null
  );
  const [dateFilter, setDateFilter] = useState<InvoiceDateFilter>(() =>
    getDefaultInvoiceDateFilter()
  );
  const [isPeriodModalVisible, setIsPeriodModalVisible] = useState(false);
  const [isCustomMonthModalVisible, setIsCustomMonthModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const appliedSearch = kind === 'invoice' ? debouncedInvoiceSearch : submittedSearch;

  const { validateValues } = useZodForm(receiptSourceSearchSchema, {
    page,
    search: appliedSearch,
  });
  const { validateValues: validateInvoiceFilters } = useZodForm(invoiceListFormSchema, {
    page,
    searchTerm: appliedSearch,
    dateFilter,
  });

  useEffect(() => {
    if (kind !== 'invoice') return;
    const timeout = setTimeout(() => {
      const term = search.trim();
      setDebouncedInvoiceSearch(term.length >= 3 ? term : '');
      setPage(0);
    }, 300);
    return () => clearTimeout(timeout);
  }, [kind, search]);

  const load = useCallback(
    async (requestedPage: number, term: string) => {
      const current = ++requestId.current;
      setLoading(true);
      setError('');
      try {
        const values = await validateValues({ page: requestedPage, search: term }, (errors) => {
          if (current === requestId.current) {
            setError(Object.values(flattenFormErrors(errors))[0] || 'Confira a busca.');
          }
        });
        if (current !== requestId.current || !values) return;

        if (kind === 'invoice') {
          const invoiceFilters = await validateInvoiceFilters(
            { page: values.page, searchTerm: values.search, dateFilter },
            (errors) => {
              if (current === requestId.current) {
                setError(Object.values(flattenFormErrors(errors))[0] || 'Confira o período.');
              }
            }
          );
          if (current !== requestId.current || !invoiceFilters) return;
          const result = await fetchReceiptInvoiceSources(
            invoiceFilters.page,
            invoiceFilters.searchTerm,
            invoiceFilters.dateFilter
          );
          if (current !== requestId.current) return;
          setRows(
            result.data
              .filter(
                (value: Invoice) =>
                  Array.isArray(value.supplierStockOrigins) &&
                  value.supplierStockOrigins.includes('normal')
              )
              .map((value: Invoice) => ({ kind: 'invoice', value }))
          );
          setCount(result.count);
        } else {
          const result = await withTimeout(
            fetchMobilePurchases(values.page, { search: values.search }),
            12_000,
            null,
            'mobile:receipt-purchase-sources'
          );
          if (!result) throw new Error('A busca de pedidos demorou. Tente novamente.');
          if (current !== requestId.current) return;
          setRows(result.data.map((value) => ({ kind: 'purchase', value })));
          setCount(result.count);
        }
      } catch (cause) {
        if (current === requestId.current) {
          setRows([]);
          setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as opções.');
        }
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    },
    [dateFilter, kind, validateInvoiceFilters, validateValues]
  );

  useEffect(() => {
    void load(page, appliedSearch);
    return () => {
      requestId.current += 1;
    };
  }, [appliedSearch, load, page]);

  const choose = async (row: ReceiptSourceRow) => {
    if (opening) return;
    if (row.kind === 'purchase') {
      if (row.value.status === 'cancelled') return;
      setOpening(row.value.id);
      try {
        await onSelectPurchase(row.value);
      } finally {
        setOpening(null);
      }
      return;
    }
    const reason = invoiceReason(row.value);
    if (reason || row.value.isInUse) return;
    if (isInvoiceXmlIncomplete(row.value)) {
      setSummaryInvoiceForXmlImport(row.value);
      return;
    }
    if (row.value.hasPendingBindings) {
      setMappingInvoice(row.value);
      return;
    }
    setOpening(row.value.id);
    try {
      await onSelectInvoice(row.value);
    } catch (cause) {
      Alert.alert(
        'Não foi possível usar a nota',
        cause instanceof Error ? cause.message : 'Confira a nota e tente novamente.'
      );
    } finally {
      setOpening(null);
    }
  };

  const uploadSummaryInvoiceXml = async (
    file: DocumentPickerAsset,
    onStatusChange: (message: string) => void,
    expectedAccessKey?: string
  ) => {
    try {
      onStatusChange('Lendo o arquivo XML...');
      const response = await fetch(file.uri);
      if (!response.ok) throw new Error('Não foi possível ler o XML selecionado.');
      const xmlText = await response.text();
      if (expectedAccessKey !== undefined) {
        const expectedKey = normalizeFiscalIdentifier(expectedAccessKey);
        if (expectedKey.length !== 44 || extractNfeAccessKey(xmlText) !== expectedKey) {
          throw new Error(
            'O XML selecionado não corresponde à chave desta nota fiscal incompleta.'
          );
        }
      }
      await stockService.importInboundInvoiceXml(xmlText, onStatusChange);
      setSummaryInvoiceForXmlImport(null);
      await load(page, appliedSearch);
    } catch (cause) {
      Alert.alert(
        'Não foi possível importar o XML',
        cause instanceof Error ? cause.message : 'Confira o arquivo e tente novamente.'
      );
    }
  };

  const consultSummaryInvoice = async (key: string) => {
    const accessKey = normalizeFiscalIdentifier(key);
    if (accessKey.length !== 44) return;
    try {
      await Linking.openURL(
        `https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&nfe=${accessKey}`
      );
    } catch {
      Alert.alert(
        'Não foi possível abrir o Portal Nacional da NF-e',
        'Tente novamente em instantes.'
      );
    }
  };

  return {
    search,
    setSearch,
    setSubmittedSearch,
    setDebouncedInvoiceSearch,
    appliedSearch,
    page,
    setPage,
    rows,
    count,
    mappingInvoice,
    setMappingInvoice,
    summaryInvoiceForXmlImport,
    setSummaryInvoiceForXmlImport,
    dateFilter,
    setDateFilter,
    isPeriodModalVisible,
    setIsPeriodModalVisible,
    isCustomMonthModalVisible,
    setIsCustomMonthModalVisible,
    loading,
    opening,
    error,
    load,
    choose,
    uploadSummaryInvoiceXml,
    consultSummaryInvoice,
  };
}
