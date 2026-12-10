import React, { useEffect, useRef, useState } from 'react';
import Product, { Variation } from '@/pages/types/product.type';
import ProductAutocomplete from '@/components/selectors/ProductAutocomplete';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { manualStockAdjustmentFormSchema } from '../../../../../../../shared-utils/inventoryMoveSchemas';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { saveInventoryMove } from '@/pages/utils/inventoryService';
import { inboundInvoiceCatalogSearchFormSchema } from '../../../../../../../shared-utils/schemas/stock/inboundProductLinkFormSchemas';
import {
  fetchManualAdjustmentCurrentStock,
  searchManualAdjustmentSuppliers,
  type ManualAdjustmentSupplierOption,
} from '@/pages/utils/inventoryService/manualStockAdjustmentService';

interface ManualStockAdjustmentModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export const ManualStockAdjustmentModal: React.FC<ManualStockAdjustmentModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [supplierQuery, setSupplierQuery] = useState('');
  const [supplier, setSupplier] = useState<ManualAdjustmentSupplierOption | null>(null);
  const [supplierSuggestions, setSupplierSuggestions] = useState<ManualAdjustmentSupplierOption[]>([]);
  const [supplierSearchOpen, setSupplierSearchOpen] = useState(false);
  const [supplierSearchLoading, setSupplierSearchLoading] = useState(false);
  const [supplierSearchError, setSupplierSearchError] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [variation, setVariation] = useState<Variation | undefined>();
  const [currentStock, setCurrentStock] = useState<number | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const [newDesiredStock, setNewDesiredStock] = useState('');
  const supplierRequestRef = useRef<AbortController | null>(null);
  const supplierRevisionRef = useRef(0);
  const stockRevisionRef = useRef(0);
  const mountedRef = useRef(false);
  const savingRef = useRef(false);
  const blockedRef = useRef(false);
  const formValues = {
    supplierId: supplier?.id || '',
    supplierName: supplier?.name || '',
    productId: product?.id || '',
    variationId: variation?.id || '',
    productDescription: variation?.name || product?.name || '',
    currentStock: currentStock ?? 0,
    newDesiredStock,
  };
  const form = useZodForm(manualStockAdjustmentFormSchema, formValues);
  const supplierSearchForm = useZodForm(inboundInvoiceCatalogSearchFormSchema, { query: supplierQuery });
  const validateSupplierSearch = supplierSearchForm.validateValues;

  useEffect(() => {
    if (!isOpen) return;
    mountedRef.current = true;
    setSupplierQuery('');
    setSupplier(null);
    setSupplierSuggestions([]);
    setSupplierSearchOpen(false);
    setSupplierSearchError('');
    setProductSearch('');
    setProduct(null);
    setVariation(undefined);
    setCurrentStock(null);
    setNewDesiredStock('');
    setError('');
    setUncertain(false);
    blockedRef.current = false;
    return () => {
      mountedRef.current = false;
      supplierRequestRef.current?.abort();
      stockRevisionRef.current += 1;
    };
  }, [isOpen]);

  useEffect(() => {
    const query = supplierQuery.trim();
    const revision = ++supplierRevisionRef.current;
    supplierRequestRef.current?.abort();
    supplierRequestRef.current = null;
    setSupplierSuggestions([]);
    setSupplierSearchError('');

    if (!isOpen || query.length < 3 || supplier) {
      setSupplierSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    supplierRequestRef.current = controller;
    const timer = setTimeout(() => {
      setSupplierSearchLoading(true);
      void validateSupplierSearch({ query })
        .then((values) => values ? searchManualAdjustmentSuppliers(values.query, controller.signal) : [])
        .then((results) => {
          if (revision === supplierRevisionRef.current && !controller.signal.aborted) {
            setSupplierSuggestions(results.slice(0, 5));
          }
        })
        .catch((cause) => {
          if (revision === supplierRevisionRef.current && !controller.signal.aborted) {
            setSupplierSearchError(
              cause instanceof Error ? cause.message : 'Não foi possível buscar fornecedores.'
            );
          }
        })
        .finally(() => {
          if (revision === supplierRevisionRef.current && !controller.signal.aborted) {
            setSupplierSearchLoading(false);
          }
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
      if (revision === supplierRevisionRef.current) supplierRevisionRef.current += 1;
    };
  }, [isOpen, supplier, supplierQuery, validateSupplierSearch]);

  useEffect(() => {
    if (!isOpen || !product?.id || !variation?.id) return;
    const revision = ++stockRevisionRef.current;
    setStockLoading(true);
    setCurrentStock(null);
    setNewDesiredStock('');
    setError('');
    void withTimeout(
      fetchManualAdjustmentCurrentStock(product.id, variation.id),
      10_000,
      null,
      'estoque:ajuste-manual-saldo',
    )
      .then((stock) => {
        if (!mountedRef.current || revision !== stockRevisionRef.current) return;
        if (stock === null) throw new Error('Não foi possível confirmar o saldo atual.');
        setCurrentStock(stock);
      })
      .catch((cause) => {
        if (!mountedRef.current || revision !== stockRevisionRef.current) return;
        setError(cause instanceof Error ? cause.message : 'Não foi possível consultar o saldo.');
      })
      .finally(() => {
        if (mountedRef.current && revision === stockRevisionRef.current) setStockLoading(false);
      });
  }, [isOpen, product?.id, variation?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingRef.current) onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen, onClose]);

  const selectSupplier = (option: ManualAdjustmentSupplierOption) => {
    setSupplier(option);
    setSupplierQuery(option.name);
    setSupplierSearchOpen(false);
    setSupplierSuggestions([]);
    setProductSearch('');
    setProduct(null);
    setVariation(undefined);
    setCurrentStock(null);
    setNewDesiredStock('');
    setError('');
  };

  const clearSupplier = () => {
    if (saving) return;
    setSupplier(null);
    setSupplierQuery('');
    setProductSearch('');
    setProduct(null);
    setVariation(undefined);
    setCurrentStock(null);
    setNewDesiredStock('');
    setSupplierSearchOpen(false);
  };

  const selectProduct = (selectedProduct: Product, selectedVariation?: Variation) => {
    const selected = selectedVariation || selectedProduct.variations?.find((item) => item.id);
    if (!selected?.id || !selectedProduct.id) {
      setError('Este produto não possui uma variação de estoque disponível.');
      return;
    }
    setProduct(selectedProduct);
    setVariation(selected);
    setProductSearch('');
  };

  const handleSave = async () => {
    if (savingRef.current || blockedRef.current || saving || !product?.id || !variation?.id || currentStock === null) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await form.validateAndRun(formValues, async (values) => {
        const latestStock = await withTimeout(
          fetchManualAdjustmentCurrentStock(values.productId, values.variationId),
          10_000,
          null,
          'estoque:ajuste-manual-revalidar',
        );
        if (latestStock === null) throw new Error('Não foi possível revalidar o saldo atual.');
        if (latestStock !== values.currentStock) {
          setCurrentStock(latestStock);
          throw new Error('O saldo mudou. Atualizamos o saldo atual; confira o novo valor antes de salvar.');
        }
        const saved = await withTimeout(
          saveInventoryMove({
            productId: values.productId,
            variationId: values.variationId,
            productDescription: values.productDescription,
            type: values.type,
            quantity: values.quantity,
            date: new Date().toISOString(),
            label: values.label,
            observation: values.observation,
            relatedEntityType: 'manual',
          }, values.currentStock).then((move) => ({ move })),
          30_000,
          null,
          'estoque:ajuste-manual',
        );
        if (!saved?.move?.id) {
          throw Object.assign(
            new Error('Não foi possível confirmar a gravação. Consulte o histórico antes de repetir.'),
            { uncertain: true },
          );
        }
        onClose();
      }, (validationErrors) => {
        const firstError = Object.values(flattenFormErrors(validationErrors))[0];
        setError(firstError || 'Confira os campos informados.');
      });
    } catch (cause) {
      const details = cause as { uncertain?: boolean; persistedMoveId?: string };
      if (details?.uncertain) {
        blockedRef.current = true;
        setUncertain(true);
        setError(details.persistedMoveId
          ? 'O ajuste foi registrado, mas o saldo não foi confirmado. Consulte o histórico antes de tentar novamente.'
          : 'Não foi possível confirmar a gravação. Consulte o histórico antes de tentar novamente.');
      } else {
        setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o ajuste.');
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="manual-stock-adjustment-title">
      <button type="button" tabIndex={-1} aria-label="Fechar formulário" className="absolute inset-0 cursor-default bg-slate-950/60 backdrop-blur-sm" onClick={() => !saving && onClose()} />
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-slate-800">
          <div>
            <h2 id="manual-stock-adjustment-title" className="text-base font-black text-slate-900 dark:text-white">Novo ajuste manual</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Defina o saldo correto para uma variação de produto.</p>
          </div>
          <button type="button" disabled={saving} onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800" aria-label="Fechar">
            <i aria-hidden="true" className="bi bi-x-lg" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}

          <div className="space-y-2">
            <label htmlFor="manual-adjustment-supplier" className="text-xs font-bold text-slate-700 dark:text-slate-200">Fornecedor</label>
            {supplier ? (
              <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-emerald-400 bg-emerald-50 px-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                <span className="truncate text-sm font-semibold text-emerald-900 dark:text-emerald-100">{supplier.name}</span>
                <button type="button" disabled={saving} onClick={clearSupplier} className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:text-emerald-200 dark:hover:bg-emerald-900/50">Trocar</button>
              </div>
            ) : (
              <div className="relative">
                <input
                  id="manual-adjustment-supplier"
                  type="search"
                  autoComplete="off"
                  value={supplierQuery}
                  disabled={saving}
                  onFocus={() => setSupplierSearchOpen(true)}
                  onChange={(event) => {
                    setSupplierQuery(event.target.value);
                    setSupplierSearchOpen(true);
                    setSupplier(null);
                    setProduct(null);
                    setVariation(undefined);
                    setCurrentStock(null);
                    setNewDesiredStock('');
                  }}
                  placeholder="Digite ao menos 3 caracteres"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                {supplierSearchOpen && supplierQuery.trim().length >= 3 && (
                  <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" role="listbox" aria-label="Fornecedores encontrados">
                    {supplierSearchLoading ? <p className="px-3 py-3 text-sm text-slate-500" role="status">Buscando fornecedores…</p>
                      : supplierSearchError ? <p className="px-3 py-3 text-sm text-rose-700" role="alert">{supplierSearchError}</p>
                        : supplierSuggestions.length ? supplierSuggestions.slice(0, 5).map((option) => (
                          <button key={option.id} type="button" role="option" aria-selected={false} onClick={() => selectSupplier(option)} className="block w-full px-3 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-blue-50 dark:text-slate-100 dark:hover:bg-slate-800">{option.name}</button>
                        )) : <p className="px-3 py-3 text-sm text-slate-500">Nenhum fornecedor encontrado.</p>}
                  </div>
                )}
                {supplierQuery.trim().length > 0 && supplierQuery.trim().length < 3 && <p className="text-xs text-slate-500">Digite ao menos 3 caracteres para buscar.</p>}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Produto</label>
            {product && variation ? (
              <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-emerald-400 bg-emerald-50 px-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                <span className="truncate text-sm font-semibold text-emerald-900 dark:text-emerald-100">{variation.name || product.name}</span>
                <button type="button" disabled={saving} onClick={() => { setProduct(null); setVariation(undefined); setCurrentStock(null); setNewDesiredStock(''); }} className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:text-emerald-200 dark:hover:bg-emerald-900/50">Trocar</button>
              </div>
            ) : (
              // A busca filtra o fornecedor no servidor e usa uma janela de pais maior porque as sugestões finais são variações.
              <ProductAutocomplete
                value={productSearch}
                onChange={setProductSearch}
                onSelect={selectProduct}
                supplierId={supplier?.id}
                variationsOnly
                productsOnly
                filterCombosOnServer
                allowedProductKinds={['normal']}
                includeTrashEligibility={false}
                maxSuggestions={20}
                disabled={!supplier || saving}
                placeholder={supplier ? 'Buscar produto do fornecedor...' : 'Selecione um fornecedor primeiro'}
                className="w-full"
                inputClassName="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
              />
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="manual-adjustment-current-stock" className="text-xs font-bold text-slate-700 dark:text-slate-200">Saldo atual</label>
              <input id="manual-adjustment-current-stock" readOnly value={!variation ? '' : stockLoading ? 'Consultando…' : currentStock ?? ''} placeholder="Selecione um produto" className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-3 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200" />
            </div>
            <div className="space-y-2">
              <label htmlFor="manual-adjustment-new-stock" className="text-xs font-bold text-slate-700 dark:text-slate-200">Novo saldo</label>
              <input id="manual-adjustment-new-stock" type="number" min="0" step="1" inputMode="numeric" value={newDesiredStock} disabled={!variation || stockLoading || saving} onChange={(event) => setNewDesiredStock(event.target.value)} placeholder="Ex.: 12" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800" />
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">O histórico registra um ajuste com a diferença necessária para chegar ao novo saldo.</p>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button type="button" disabled={saving} onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancelar</button>
            <button type="button" disabled={saving || uncertain || !supplier || !product || !variation || currentStock === null || stockLoading} onClick={() => void handleSave()} className="inline-flex min-w-36 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? <><i aria-hidden="true" className="bi bi-arrow-repeat animate-spin" /> Salvando…</> : 'Salvar ajuste'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManualStockAdjustmentModal;
