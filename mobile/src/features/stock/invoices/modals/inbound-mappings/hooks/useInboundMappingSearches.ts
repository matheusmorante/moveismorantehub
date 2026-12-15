import { useEffect, useMemo, useRef, useState } from 'react';
import { hasProductAutocompleteTerm } from '../../../../../../../../shared-utils/productAutocompleteFormSchema';
import { useZodForm } from '../../../../../../hooks/useZodForm';
import {
  inboundInvoiceCatalogSearchFormSchema,
  inboundInvoiceProductSearchFormSchema,
  INBOUND_INVOICE_SEARCH_DEBOUNCE_MS,
  INBOUND_INVOICE_SEARCH_MIN_CHARACTERS,
  INBOUND_INVOICE_PRODUCT_SEARCH_RESULT_LIMIT,
  INBOUND_INVOICE_SEARCH_RESULT_LIMIT,
} from '../../../../../../../../shared-utils/inboundProductLinkFormSchemas';
import * as stockService from '../../../../../../services/stockService';
import type { CompositionLink, MappingItem, Product, Supplier } from '../types';

interface UseInboundMappingSearchesParams {
  visible: boolean;
  supplierId: string;
  items: MappingItem[];
}

export const useInboundMappingSearches = ({
  visible,
  supplierId,
  items,
}: UseInboundMappingSearchesParams) => {
  const [supplierSearch, setSupplierSearch] = useState('');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierSearchError, setSupplierSearchError] = useState('');
  const [supplierSearchLoading, setSupplierSearchLoading] = useState(false);
  const [supplierRetryVersion, setSupplierRetryVersion] = useState(0);
  const supplierSearchForm = useZodForm(inboundInvoiceCatalogSearchFormSchema, { query: '' });

  const [queries, setQueries] = useState<Record<number, string>>({});
  const [products, setProducts] = useState<Record<number, Product[]>>({});
  const [productSearchLoading, setProductSearchLoading] = useState<Record<number, boolean>>({});
  const [productSearchErrors, setProductSearchErrors] = useState<Record<number, string>>({});
  const [productRetryVersions, setProductRetryVersions] = useState<Record<number, number>>({});
  const productRequests = useRef(new Map<string, { key: string; cancel: () => void }>());
  const productSearchForm = useZodForm(inboundInvoiceProductSearchFormSchema, {
    query: '',
    supplierId: '',
    excludedLinks: [],
    itemType: undefined,
  });

  const excludedLinks = useMemo(
    () => items.flatMap((item) => {
      if (item.linkMode === 'not_applicable') return [];
      return [
        ...(item.matchedProductId
          ? [{ productId: item.matchedProductId, variationId: item.matchedVariationId }]
          : []),
        ...(item.compositionLinks || []).map((link: CompositionLink) => ({
          productId: link.productId,
          variationId: link.variationId,
        })),
      ];
    }),
    [items]
  );

  const setSupplierSearchQuery = (query: string) => {
    setSupplierSearch(query);
    setSuppliers([]);
    setSupplierSearchError('');
  };

  const setProductSearchQuery = (itemNumber: number, query: string) => {
    if (queries[itemNumber] === query) return;
    setQueries((current) => ({ ...current, [itemNumber]: query }));
    setProducts((current) => ({ ...current, [itemNumber]: [] }));
    setProductSearchErrors((current) => ({ ...current, [itemNumber]: '' }));
    setProductSearchLoading((current) => ({ ...current, [itemNumber]: false }));
  };

  const clearProductSearches = () => {
    setQueries({});
    setProducts({});
    setProductSearchErrors({});
    setProductSearchLoading({});
  };

  useEffect(() => {
    if (!visible) {
      setSuppliers([]);
      setSupplierSearchError('');
      setSupplierSearchLoading(false);
      setQueries({});
      setProducts({});
      setProductSearchErrors({});
      setProductSearchLoading({});
      setSupplierRetryVersion(0);
      setProductRetryVersions({});
      return;
    }

    const term = supplierSearch.trim();
    if (supplierId || term.length < INBOUND_INVOICE_SEARCH_MIN_CHARACTERS) {
      setSuppliers([]);
      setSupplierSearchError('');
      setSupplierSearchLoading(false);
      return;
    }

    let active = true;
    const requestController = new AbortController();
    setSuppliers([]);
    setSupplierSearchError('');
    setSupplierSearchLoading(true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const values = await supplierSearchForm.validateValues({ query: supplierSearch });
          if (!active) return;
          if (!values) {
            setSupplierSearchLoading(false);
            return;
          }

          const rows = await stockService.searchInboundInvoiceSuppliers(
            values.query,
            requestController.signal
          );
          if (active && !requestController.signal.aborted) {
            setSuppliers((rows as Supplier[]).slice(0, INBOUND_INVOICE_SEARCH_RESULT_LIMIT));
            setSupplierSearchError('');
          }
        } catch (error) {
          if (!active || requestController.signal.aborted) return;
          console.warn('[InboundInvoiceMappings] supplier search failed', error);
          setSuppliers([]);
          setSupplierSearchError('Não foi possível buscar fornecedores. Tente novamente.');
        } finally {
          if (active && !requestController.signal.aborted) setSupplierSearchLoading(false);
        }
      })();
    }, INBOUND_INVOICE_SEARCH_DEBOUNCE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
      requestController.abort();
    };
  }, [visible, supplierSearch, supplierId, supplierRetryVersion, supplierSearchForm.validateValues]);

  useEffect(() => {
    const requests = productRequests.current;
    return () => {
      requests.forEach((request) => request.cancel());
      requests.clear();
    };
  }, []);

  useEffect(() => {
    const requests = productRequests.current;
    if (!visible || !supplierId) {
      if (!requests.size) return;
      requests.forEach((request) => request.cancel());
      requests.clear();
      setProducts({});
      setProductSearchErrors({});
      setProductSearchLoading({});
      return;
    }

    // Editar outra linha não deve reiniciar as pesquisas da nota inteira.
    const scope = JSON.stringify([supplierId, excludedLinks]);
    const modes = new Map(items.map((item) => [String(item.itemNumber), item.linkMode]));
    for (const [number, request] of requests) {
      if (!hasProductAutocompleteTerm(queries[Number(number)] || '') || !modes.has(number) || modes.get(number) === 'not_applicable') {
        request.cancel();
        requests.delete(number);
        setProducts((current) => ({ ...current, [number]: [] }));
        setProductSearchErrors((current) => ({ ...current, [number]: '' }));
        setProductSearchLoading((current) => ({ ...current, [number]: false }));
      }
    }
    for (const [itemNumber, query] of Object.entries(queries)) {
      if (!hasProductAutocompleteTerm(query)) continue;
      const previous = requests.get(itemNumber);
      const mode = modes.get(itemNumber);
      if (!modes.has(itemNumber) || mode === 'not_applicable') continue;
      const itemType = mode === 'composition' ? 'composition' : undefined;
      const key = JSON.stringify([scope, query, itemType, productRetryVersions[Number(itemNumber)]]);
      if (previous?.key === key) continue;
      previous?.cancel();
      setProducts((current) => ({ ...current, [itemNumber]: [] }));
      setProductSearchErrors((current) => ({ ...current, [itemNumber]: '' }));
      setProductSearchLoading((current) => ({ ...current, [itemNumber]: true }));
      const controller = new AbortController();
      const { signal } = controller;
      const timer = setTimeout(async () => {
        try {
          const values = await productSearchForm.validateValues({ query, supplierId, excludedLinks, itemType });
          if (signal.aborted) return;
          if (!values) {
            setProductSearchErrors((current) => ({ ...current, [itemNumber]: 'Confira o fornecedor e a busca.' }));
            return;
          }
          const rows = await stockService.searchInboundInvoiceProducts(
            values.query, values.supplierId, values.excludedLinks, values.itemType, signal
          );
          if (!signal.aborted) {
            setProducts((current) => ({
              ...current,
              [itemNumber]: (rows as Product[]).slice(0, INBOUND_INVOICE_PRODUCT_SEARCH_RESULT_LIMIT),
            }));
          }
        } catch {
          if (!signal.aborted) {
            setProductSearchErrors((current) => ({
              ...current,
              [itemNumber]: 'Não foi possível buscar produtos. Tente novamente.',
            }));
          }
        } finally {
          if (!signal.aborted) setProductSearchLoading((current) => ({ ...current, [itemNumber]: false }));
        }
      }, INBOUND_INVOICE_SEARCH_DEBOUNCE_MS);
      requests.set(itemNumber, { key, cancel: () => { clearTimeout(timer); controller.abort(); } });
    }
  }, [visible, supplierId, items, excludedLinks, queries, productRetryVersions, productSearchForm.validateValues]);

  const retrySupplierSearch = () => setSupplierRetryVersion((current) => current + 1);
  const retryProductSearch = (itemNumber: number) =>
    setProductRetryVersions((current) => ({
      ...current,
      [itemNumber]: (current[itemNumber] || 0) + 1,
    }));

  return {
    supplierSearch,
    setSupplierSearch,
    searchSuppliers: setSupplierSearchQuery,
    suppliers,
    setSuppliers,
    supplierSearchError,
    supplierSearchLoading,
    retrySupplierSearch,
    queries,
    setQueries: setProductSearchQuery,
    clearProductSearches,
    products,
    productSearchLoading,
    productSearchErrors,
    retryProductSearch,
  };
};
