import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useZodForm } from '../../../../../hooks/useZodForm';
import { inboundInvoiceCatalogSearchFormSchema } from '../../../../../../../shared-utils/schemas/stock/inboundProductLinkFormSchemas';
import {
  hasProductAutocompleteTerm,
  productAutocompleteFormSchema,
} from '../../../../../../../shared-utils/productAutocompleteFormSchema';
import {
  searchManualAdjustmentProducts,
  searchManualAdjustmentSuppliers,
  type ManualAdjustmentProductOption,
  type ManualAdjustmentSupplierOption,
} from '../../../../../services/stockService';

interface UseManualStockAdjustmentSearchParams {
  visible: boolean;
  mounted: MutableRefObject<boolean>;
  saving: boolean;
  onSelectionCleared: () => void;
  onProductSelected?: () => void;
  onSupplierSelected?: () => void;
}

/** Gerencia busca paginada com debounce e abort de fornecedores e produtos no ajuste manual. */
export function useManualStockAdjustmentSearch({
  visible,
  mounted,
  saving,
  onSelectionCleared,
  onProductSelected,
  onSupplierSelected,
}: UseManualStockAdjustmentSearchParams) {
  const [supplierQuery, setSupplierQuery] = useState('');
  const [supplier, setSupplier] = useState<ManualAdjustmentSupplierOption | null>(null);
  const [supplierResults, setSupplierResults] = useState<ManualAdjustmentSupplierOption[]>([]);
  const [supplierSearchOpen, setSupplierSearchOpen] = useState(false);
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierError, setSupplierError] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [products, setProducts] = useState<ManualAdjustmentProductOption[]>([]);
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [productLoading, setProductLoading] = useState(false);
  const [productError, setProductError] = useState('');
  const [product, setProduct] = useState<ManualAdjustmentProductOption | null>(null);

  const supplierRevision = useRef(0);
  const productRevision = useRef(0);

  const supplierSearchForm = useZodForm(inboundInvoiceCatalogSearchFormSchema, { query: supplierQuery });
  const productSearchForm = useZodForm(productAutocompleteFormSchema, {
    query: productQuery,
    supplierId: supplier?.id || '',
    parentsOnly: false,
    variationsOnly: true,
    includeDeactivated: false,
    excludeCombos: true,
    compositionsOnly: false,
  });
  const validateSupplierSearch = supplierSearchForm.validateValues;
  const validateProductSearch = productSearchForm.validateValues;

  useEffect(() => {
    if (!visible) return;
    setSupplierQuery('');
    setSupplier(null);
    setSupplierResults([]);
    setSupplierSearchOpen(false);
    setSupplierError('');
    setProductQuery('');
    setProducts([]);
    setProductSearchOpen(false);
    setProductError('');
    setProduct(null);
    return () => {
      supplierRevision.current += 1;
      productRevision.current += 1;
    };
  }, [visible]);

  useEffect(() => {
    const query = supplierQuery.trim();
    const revision = ++supplierRevision.current;
    setSupplierResults([]);
    setSupplierError('');
    if (!visible || supplier || query.length < 3) {
      setSupplierLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      setSupplierLoading(true);
      void validateSupplierSearch({ query })
        .then((values) => (values ? searchManualAdjustmentSuppliers(values.query) : []))
        .then((results) => {
          if (mounted.current && supplierRevision.current === revision) {
            setSupplierResults(results.slice(0, 5));
          }
        })
        .catch((cause) => {
          if (mounted.current && supplierRevision.current === revision) {
            setSupplierError(cause instanceof Error ? cause.message : 'Não foi possível buscar fornecedores.');
          }
        })
        .finally(() => {
          if (mounted.current && supplierRevision.current === revision) setSupplierLoading(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      if (supplierRevision.current === revision) supplierRevision.current += 1;
    };
  }, [visible, mounted, supplier, supplierQuery, validateSupplierSearch]);

  useEffect(() => {
    const query = productQuery.trim();
    const supplierId = supplier?.id || '';
    const revision = ++productRevision.current;
    setProducts([]);
    setProductError('');
    if (!visible || !supplierId || product || !productSearchOpen || !hasProductAutocompleteTerm(query)) {
      setProductLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setProductLoading(true);
      void validateProductSearch({
        query,
        supplierId,
        parentsOnly: false,
        variationsOnly: true,
        includeDeactivated: false,
        excludeCombos: true,
        compositionsOnly: false,
      })
        .then((values) =>
          values && !controller.signal.aborted
            ? searchManualAdjustmentProducts(values.query, values.supplierId || '', controller.signal)
            : []
        )
        .then((results) => {
          if (mounted.current && productRevision.current === revision) setProducts(results);
        })
        .catch((cause) => {
          if (mounted.current && productRevision.current === revision) {
            setProductError(cause instanceof Error ? cause.message : 'Não foi possível buscar produtos.');
          }
        })
        .finally(() => {
          if (mounted.current && productRevision.current === revision) setProductLoading(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (productRevision.current === revision) productRevision.current += 1;
    };
  }, [visible, mounted, supplier, product, productQuery, productSearchOpen, validateProductSearch]);

  const selectSupplier = (option: ManualAdjustmentSupplierOption) => {
    setSupplier(option);
    setSupplierQuery(option.name);
    setSupplierSearchOpen(false);
    setSupplierResults([]);
    setProductQuery('');
    setProducts([]);
    setProduct(null);
    onSupplierSelected?.();
  };

  const clearSupplier = () => {
    if (saving) return;
    setSupplier(null);
    setSupplierQuery('');
    setSupplierResults([]);
    setProductQuery('');
    setProducts([]);
    setProduct(null);
    onSelectionCleared();
  };

  const selectProduct = (item: ManualAdjustmentProductOption) => {
    setProduct(item);
    setProductQuery('');
    setProducts([]);
    setProductSearchOpen(false);
    setProductError('');
    onProductSelected?.();
  };

  const clearProduct = () => {
    if (saving) return;
    setProduct(null);
    setProductQuery('');
    setProducts([]);
    onSelectionCleared();
  };

  const handleSupplierQueryChange = (value: string) => {
    setSupplierQuery(value);
    setSupplierSearchOpen(true);
    setSupplier(null);
    setProduct(null);
    onSelectionCleared();
  };

  const handleProductQueryChange = (value: string) => {
    setProductQuery(value);
    setProductSearchOpen(true);
    setProduct(null);
    onSelectionCleared();
  };

  return {
    supplierQuery,
    supplier,
    supplierResults,
    supplierSearchOpen,
    setSupplierSearchOpen,
    supplierLoading,
    supplierError,
    productQuery,
    products,
    productSearchOpen,
    setProductSearchOpen,
    productLoading,
    productError,
    product,
    selectSupplier,
    clearSupplier,
    selectProduct,
    clearProduct,
    handleSupplierQueryChange,
    handleProductQueryChange,
  };
}
