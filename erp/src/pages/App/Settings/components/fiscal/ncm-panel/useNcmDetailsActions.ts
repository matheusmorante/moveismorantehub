import { useEffect, useMemo, useState } from 'react';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import {
  ncmCorrelationFormSchema,
  ncmProductReviewFormSchema,
} from '../../../../../../../../shared-utils/ncmManagementFormSchemas';
import { searchFormSchema } from '../../../../../../../../shared-utils/lookupFormSchemas';
import { ncmService, type NcmSearchResult } from '@/services/fiscal/ncmService';
import {
  applyNcmProductReviews,
  fetchNcmDetails,
  fetchNcmProductsPage,
  getNcmAdminErrorMessage,
  registerNcmCorrelation,
  type NcmChangeEvent,
  type NcmCorrelationRecord,
  type NcmProduct,
  type NcmRelationType,
} from '@/services/fiscal/ncmAdminService';
import { requestConfirmation } from '@/components/shared/confirmationService';
import { getNcmStatus, type NcmRow } from '../NcmCatalogResults';
import { NCM_PAGE_SIZE } from './useNcmCatalogActions';

interface UseNcmDetailsActionsParams {
  setErrorMessage: (message: string) => void;
  reloadCatalog: () => Promise<void>;
}

/** Gerencia detalhes do NCM, revisão em lote de produtos vinculados e registro de correlações. */
export function useNcmDetailsActions({
  setErrorMessage,
  reloadCatalog,
}: UseNcmDetailsActionsParams) {
  const [selectedRow, setSelectedRow] = useState<NcmRow | null>(null);
  const [products, setProducts] = useState<NcmProduct[]>([]);
  const [productsTotal, setProductsTotal] = useState(0);
  const [productPage, setProductPage] = useState(0);
  const [productPageSize, setProductPageSize] = useState(NCM_PAGE_SIZE);
  const [events, setEvents] = useState<NcmChangeEvent[]>([]);
  const [correlations, setCorrelations] = useState<NcmCorrelationRecord[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [destinationQuery, setDestinationQuery] = useState('');
  const [destinationResults, setDestinationResults] = useState<NcmSearchResult[]>([]);
  const [destination, setDestination] = useState<NcmSearchResult | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isAddingCorrelation, setIsAddingCorrelation] = useState(false);
  const [correlationType, setCorrelationType] = useState<NcmRelationType>('one_to_one');
  const [correlationVersion, setCorrelationVersion] = useState('');
  const [isSavingCorrelation, setIsSavingCorrelation] = useState(false);

  const productReviewForm = useZodForm(ncmProductReviewFormSchema, {
    destinationCode: destination?.code || '',
    productIds: selectedProducts,
  });
  const correlationForm = useZodForm(ncmCorrelationFormSchema, {
    sourceCode: selectedRow?.code || '',
    destinationCode: destination?.code || '',
    relationType: correlationType,
    version: correlationVersion,
  });
  const { validateValues: validateDestination } = useZodForm(searchFormSchema, {
    search: destinationQuery,
  });

  useEffect(() => {
    const selectedDestinationLabel = destination
      ? `${destination.code} · ${destination.official_description}`
      : null;
    if (
      destinationQuery.trim().length < 2 ||
      (selectedDestinationLabel && destinationQuery === selectedDestinationLabel)
    ) {
      setDestinationResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const values = await validateDestination({ search: destinationQuery });
        if (!values || cancelled) return;
        const results = await ncmService.searchNcms(values.search, 8, {
          includeInternalAliases: false,
        });
        if (!cancelled) setDestinationResults(results);
      } catch {
        if (!cancelled) setDestinationResults([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [destination, destinationQuery, validateDestination]);

  const loadDetails = async (row: NcmRow) => {
    setSelectedRow(row);
    setProducts([]);
    setProductsTotal(0);
    setEvents([]);
    setCorrelations([]);
    setSelectedProducts([]);
    setDestination(null);
    setDestinationQuery('');
    setIsAddingCorrelation(false);
    setCorrelationVersion('');
    setProductPage(0);
    const details = await fetchNcmDetails(row.code, productPageSize);
    if (details.productsError) setErrorMessage(details.productsError);
    else {
      setProducts(details.products);
      setProductsTotal(details.productsTotal);
    }
    setEvents(details.events);
    setCorrelations(details.correlations);
  };

  const changeProductPage = async (nextPage: number, size = productPageSize) => {
    if (!selectedRow || nextPage < 0 || nextPage * size >= productsTotal) return;
    try {
      const nextProducts = await fetchNcmProductsPage(selectedRow.code, size, nextPage * size);
      setProducts(nextProducts);
      setSelectedProducts([]);
      setProductPage(nextPage);
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível carregar os produtos vinculados.'));
    }
  };

  const applyProductReview = async () => {
    if (!selectedRow || !destination || selectedProducts.length === 0) return;
    const validated = await productReviewForm.validateAndRun(
      { destinationCode: destination.code, productIds: selectedProducts },
      (data) => data,
      (errors) => setErrorMessage(Object.values(flattenFormErrors(errors))[0])
    );
    if (!validated) return;
    const confirmed = await requestConfirmation({
      title: 'Atualizar NCM dos produtos?',
      message: `Atualizar o NCM de ${selectedProducts.length} produto(s) de ${selectedRow.code} para ${destination.code}? Essa alteração vale para operações futuras; os documentos fiscais já emitidos permanecem inalterados.`,
      confirmLabel: 'Atualizar NCM',
      type: 'warning',
    });
    if (!confirmed) return;
    setIsReviewing(true);
    setErrorMessage('');
    try {
      const updates = products
        .filter((product) => selectedProducts.includes(product.id))
        .map((product) => ({
          product_id: product.id,
          old_code: product.ncm_code,
          new_code: validated.destinationCode,
        }));
      await applyNcmProductReviews(updates);
      setSelectedProducts([]);
      setDestination(null);
      setDestinationQuery('');
      await loadDetails(selectedRow);
      await reloadCatalog();
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível aplicar a revisão dos produtos.'));
    } finally {
      setIsReviewing(false);
    }
  };

  const saveCorrelation = async () => {
    if (!selectedRow || !destination || !correlationVersion.trim()) return;
    const validated = await correlationForm.validateAndRun(
      {
        sourceCode: selectedRow.code,
        destinationCode: destination.code,
        relationType: correlationType,
        version: correlationVersion,
      },
      (data) => data,
      (errors) => setErrorMessage(Object.values(flattenFormErrors(errors))[0])
    );
    if (!validated) return;
    setIsSavingCorrelation(true);
    setErrorMessage('');
    try {
      await registerNcmCorrelation({
        sourceCode: validated.sourceCode,
        destinationCode: validated.destinationCode,
        relationType: validated.relationType,
        version: validated.version,
      });
      setIsAddingCorrelation(false);
      setCorrelationVersion('');
      await loadDetails(selectedRow);
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível registrar a correlação.'));
    } finally {
      setIsSavingCorrelation(false);
    }
  };

  const selectDocumentedSuccessor = async (code: string) => {
    setErrorMessage('');
    try {
      const entry = await ncmService.getCatalogEntry(code);
      if (!entry?.active) throw new Error(`O sucessor ${code} não está vigente na base local.`);
      setDestination({
        code: entry.code,
        official_description: entry.official_description,
        alias_match: null,
        rank: 1,
      });
      setDestinationQuery(`${entry.code} · ${entry.official_description}`);
      setSelectedProducts(products.map((product) => product.id));
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível confirmar o NCM sucessor.'));
    }
  };

  const detailStatus = useMemo(() => (selectedRow ? getNcmStatus(selectedRow) : ''), [selectedRow]);

  return {
    selectedRow,
    setSelectedRow,
    detailStatus,
    products,
    productsTotal,
    productPage,
    productPageSize,
    setProductPageSize,
    events,
    correlations,
    selectedProducts,
    setSelectedProducts,
    destinationQuery,
    setDestinationQuery,
    destinationResults,
    setDestinationResults,
    destination,
    setDestination,
    isReviewing,
    isAddingCorrelation,
    setIsAddingCorrelation,
    correlationType,
    setCorrelationType,
    correlationVersion,
    setCorrelationVersion,
    isSavingCorrelation,
    loadDetails,
    changeProductPage,
    applyProductReview,
    saveCorrelation,
    selectDocumentedSuccessor,
  };
}
