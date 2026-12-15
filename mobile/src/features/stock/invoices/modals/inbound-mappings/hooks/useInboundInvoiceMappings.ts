import { useRef, useState } from 'react';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../../../shared-utils/inboundInvoiceSupplierRules';
import { isSalvadosOnlySupplier } from '../../../../../../../../shared-utils/productSupplierStockOrigin';
import * as stockService from '../../../../../../services/stockService';
import type { Invoice } from '../../../../types/stock.types';
import {
  applyProductLinkToMappingItems,
  buildCompositionMigratedItems,
  buildNotApplicableItems,
  buildSingleModeItems,
  clearAllMappingItemLinks,
  clearSingleItemLinkFromItems,
  removeCompositionLinkFromItems,
  updateCompositionMultiplierInItems,
} from '../domain/inboundMappingItemRules';
import type { CompositionLink, MappingItem, Product, Supplier } from '../types';
import { useInboundMappingSearches } from './useInboundMappingSearches';
import { useInboundMappingSuggestions } from './useInboundMappingSuggestions';
import { useInboundQuickRegistration } from './useInboundQuickRegistration';
import { useInboundInvoiceLoader } from './mappings/useInboundInvoiceLoader';
import { useInboundMappingPersistence } from './mappings/useInboundMappingPersistence';
import { useInboundSuggestionLinking } from './mappings/useInboundSuggestionLinking';

interface UseInboundInvoiceMappingsParams {
  invoice: Invoice | null;
  visible: boolean;
  onSaved: () => void | Promise<void>;
}

export const useInboundInvoiceMappings = ({
  invoice,
  visible,
  onSaved,
}: UseInboundInvoiceMappingsParams) => {
  const [supplierFormVisible, setSupplierFormVisible] = useState(false);
  const [hasUncertainWrite, setHasUncertainWrite] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const uncertainMappingOperation = useRef('');
  const savingInFlight = useRef(false);
  const onInvoiceLoadedRef = useRef<(supplier: Supplier | null) => void>(() => undefined);

  const loader = useInboundInvoiceLoader({
    invoice,
    visible,
    uncertainMappingOperation,
    onInvoiceLoadedRef,
    setHasUncertainWrite,
    setErrorMessage,
  });

  const isSalvadosSupplier = isSalvadosOnlySupplier(
    loader.supplierStockOrigins ?? invoice?.supplierStockOrigins
  );

  const searchState = useInboundMappingSearches({
    visible: visible && !isSalvadosSupplier,
    supplierId: isSalvadosSupplier ? '' : loader.supplierId,
    items: loader.items,
  });

  onInvoiceLoadedRef.current = (loadedSupplier) => {
    searchState.setSuppliers(loadedSupplier ? [loadedSupplier] : []);
    searchState.setSupplierSearch(loadedSupplier?.full_name || '');
  };

  const persistence = useInboundMappingPersistence({
    details: loader.details,
    supplierId: loader.supplierId,
    items: loader.items,
    isSalvadosSupplier,
    setItems: loader.setItems,
    setSupplierId: loader.setSupplierId,
    setErrorMessage,
    setHasUncertainWrite,
    uncertainMappingOperation,
    savingInFlight,
    onSaved,
  });

  const suggestionState = useInboundMappingSuggestions({
    visible: visible && !isSalvadosSupplier,
    supplierId: isSalvadosSupplier ? '' : loader.supplierId,
    items: isSalvadosSupplier ? [] : loader.items,
  });

  const clearSupplier = async () => {
    if (
      loader.details &&
      ['recebida', 'received'].includes(
        String(loader.details.status_recebimento || '').toLocaleLowerCase('pt-BR')
      )
    ) {
      setErrorMessage('O fornecedor não pode ser alterado depois que a nota foi recebida.');
      return false;
    }
    if (isSalvadosSupplier) return false;
    const cleared = await persistence.persist(clearAllMappingItemLinks(loader.items), '');
    if (cleared) loader.setSupplierStockOrigins(undefined);
    return cleared;
  };

  const chooseSupplier = async (supplier: Supplier) => {
    if (
      loader.details &&
      ['recebida', 'received'].includes(
        String(loader.details.status_recebimento || '').toLocaleLowerCase('pt-BR')
      )
    ) {
      setErrorMessage('O fornecedor não pode ser alterado depois que a nota foi recebida.');
      return false;
    }
    if (isSalvadosSupplier) return false;
    const nextIsSalvadosSupplier = isSalvadosOnlySupplier(supplier.stock_origins);
    const cleared = nextIsSalvadosSupplier
      ? markInboundInvoiceItemsNotApplicable(loader.items)
      : clearAllMappingItemLinks(loader.items);
    if (await persistence.persist(cleared, supplier.id)) {
      loader.setSupplierStockOrigins(supplier.stock_origins || undefined);
      searchState.clearProductSearches();
      searchState.setSupplierSearch(supplier.full_name);
      searchState.setSuppliers([supplier]);
      return true;
    }
    return false;
  };

  const createSupplier = async (supplierData: any) => {
    const created = await stockService.saveSupplier(supplierData);
    if (!created?.id) throw new Error('O fornecedor foi salvo sem retornar um identificador.');
    if (!(await chooseSupplier(created as Supplier))) {
      throw new Error('Fornecedor criado, mas não foi possível vinculá-lo à NF-e.');
    }
    setSupplierFormVisible(false);
  };

  const linkProduct = async (item: MappingItem, product: Product) => {
    if (isSalvadosSupplier || savingInFlight.current) return false;
    const uncertainMessage = uncertainMappingOperation.current;
    if (uncertainMessage) {
      setErrorMessage(uncertainMessage);
      return false;
    }
    const nextItems = applyProductLinkToMappingItems(loader.items, item, product);
    const saved = await persistence.persist(nextItems, loader.supplierId, [item.itemNumber]);
    if (saved) searchState.setQueries(item.itemNumber, '');
    return saved;
  };

  const suggestionLinking = useInboundSuggestionLinking({
    supplierId: loader.supplierId,
    isSalvadosSupplier,
    savingInFlight,
    uncertainMappingOperation,
    setErrorMessage,
    linkProduct,
  });

  const registrationState = useInboundQuickRegistration({
    supplierId: loader.supplierId,
    linkProduct,
    retryProductSearch: searchState.retryProductSearch,
    setErrorMessage,
  });

  const toggleLinkMode = async (
    item: MappingItem,
    mode: 'single' | 'composition' | 'not_applicable'
  ) => {
    if (isSalvadosSupplier || item.linkMode === mode) return;
    if (mode === 'not_applicable') {
      await persistence.persist(buildNotApplicableItems(loader.items, item), loader.supplierId, [
        item.itemNumber,
      ]);
      return;
    }
    if (mode === 'composition') {
      await persistence.persist(
        buildCompositionMigratedItems(loader.items, item),
        loader.supplierId,
        [item.itemNumber]
      );
      return;
    }
    const links: CompositionLink[] = item.compositionLinks || [];
    if (links.length > 1) {
      setErrorMessage(
        'Remova produtos da composição até restar apenas um para voltar ao modo Único.'
      );
      return;
    }
    await persistence.persist(buildSingleModeItems(loader.items, item, links[0]), loader.supplierId, [
      item.itemNumber,
    ]);
  };

  const removeCompositionLink = async (item: MappingItem, linkId: string) => {
    if (isSalvadosSupplier) return;
    await persistence.persist(
      removeCompositionLinkFromItems(loader.items, item, linkId),
      loader.supplierId,
      [item.itemNumber]
    );
  };

  const saveCompositionMultiplier = async (item: MappingItem, linkId: string, rawValue: string) => {
    if (isSalvadosSupplier) return;
    const parsed = Number(rawValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setErrorMessage('A quantidade na composição precisa ser maior que zero.');
      return;
    }
    await persistence.persist(
      updateCompositionMultiplierInItems(loader.items, item, linkId, parsed),
      loader.supplierId,
      [item.itemNumber]
    );
  };

  const removeLink = async (item: MappingItem) => {
    if (isSalvadosSupplier) return false;
    return persistence.persist(clearSingleItemLinkFromItems(loader.items, item), loader.supplierId, [
      item.itemNumber,
    ]);
  };

  return {
    details: loader.details,
    items: loader.items,
    supplierId: loader.supplierId,
    supplierStockOrigins: loader.supplierStockOrigins,
    isSalvadosSupplier,
    setSupplierId: loader.setSupplierId,
    supplierSearch: searchState.supplierSearch,
    setSupplierSearch: searchState.setSupplierSearch,
    searchSuppliers: searchState.searchSuppliers,
    suppliers: searchState.suppliers,
    supplierSearchError: searchState.supplierSearchError,
    supplierSearchLoading: searchState.supplierSearchLoading,
    retrySupplierSearch: searchState.retrySupplierSearch,
    queries: searchState.queries,
    setQueries: searchState.setQueries,
    products: searchState.products,
    productSearchLoading: searchState.productSearchLoading,
    productSearchErrors: searchState.productSearchErrors,
    retryProductSearch: searchState.retryProductSearch,
    suggestions: suggestionState.suggestions,
    dismissedSuggestions: suggestionState.dismissedSuggestions,
    setDismissedSuggestions: suggestionState.setDismissedSuggestions,
    suggestionsLoading: suggestionState.suggestionsLoading,
    suggestionsError: suggestionState.suggestionsError,
    loading: loader.loading,
    loadError: loader.loadError,
    retryLoad: loader.retryLoad,
    saving: persistence.saving,
    checkingSuggestionPrice: suggestionLinking.checkingSuggestionPrice,
    hasUncertainWrite: hasUncertainWrite || Boolean(uncertainMappingOperation.current),
    errorMessage,
    setErrorMessage,
    supplierFormVisible,
    setSupplierFormVisible,
    ...registrationState,
    chooseSupplier,
    clearSupplier,
    createSupplier,
    linkProduct,
    linkSuggestedProduct: suggestionLinking.linkSuggestedProduct,
    toggleLinkMode,
    removeCompositionLink,
    saveCompositionMultiplier,
    removeLink,
    handleRetrySuggestions: suggestionState.handleRetrySuggestions,
  };
};
