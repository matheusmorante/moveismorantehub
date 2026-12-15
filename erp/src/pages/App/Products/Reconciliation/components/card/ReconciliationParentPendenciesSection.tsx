import type React from 'react';
import CategoryAutocomplete from '../../../../../../components/selectors/CategoryAutocomplete';
import { VariationAttributeValueInput } from '../../../components/variationTabs/VariationAttributeValueInput';
import type { ProductPendency } from '../../types/reconciliation.types';
import { SupplierSearchField } from '../SupplierSearchField';
import type { useReconciliationSupplierSearch } from '../useReconciliationSupplierSearch';

interface ReconciliationParentPendenciesSectionProps {
  readonly editableParentPendencies: readonly ProductPendency[];
  readonly sharedAttributePendencies: readonly ProductPendency[];
  readonly variationsCount: number;
  readonly supplierSearch: ReturnType<typeof useReconciliationSupplierSearch>;
  readonly supplierId: string;
  readonly categoryId: string;
  readonly ncm: string;
  readonly price: string;
  readonly disabled: boolean;
  readonly onSelectSupplier: (id: string) => void;
  readonly onSelectCategory: (cat: { id: string; name: string }) => void;
  readonly onRemoveCategory: () => void;
  readonly onChangeNcm: (value: string) => void;
  readonly onChangePrice: (value: string) => void;
  readonly onApplySharedAttribute: (attrName: string, value: string) => void;
}

/** Renders parent-level pending fields and shared variation attribute inheritance controls. */
export const ReconciliationParentPendenciesSection: React.FC<
  ReconciliationParentPendenciesSectionProps
> = ({
  editableParentPendencies,
  sharedAttributePendencies,
  variationsCount,
  supplierSearch,
  supplierId,
  categoryId,
  ncm,
  price,
  disabled,
  onSelectSupplier,
  onSelectCategory,
  onRemoveCategory,
  onChangeNcm,
  onChangePrice,
  onApplySharedAttribute,
}) => {
  if (editableParentPendencies.length === 0) return null;

  return (
    <div className="rounded-2xl border border-amber-200/70 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/10 p-3 sm:p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-amber-500" />
        <h4 className="text-[11px] font-black uppercase tracking-widest text-amber-900 dark:text-amber-300">
          Pendências do Produto (Pai)
        </h4>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {editableParentPendencies.some((p) => p.type === 'supplier') && (
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-400 tracking-wider flex items-center gap-1">
              <i className="bi bi-exclamation-circle" /> Fornecedores
            </label>
            <SupplierSearchField
              suppliers={supplierSearch.suppliers}
              selectedSupplierId={supplierId}
              isSearching={supplierSearch.isSearching}
              disabled={disabled}
              onQueryChange={supplierSearch.handleQueryChange}
              onSelect={onSelectSupplier}
            />
          </div>
        )}

        {editableParentPendencies.some((p) => p.type === 'category') && (
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-400 tracking-wider flex items-center gap-1">
              <i className="bi bi-exclamation-circle" /> Categoria
            </label>
            <CategoryAutocomplete
              filter="categories"
              selectedIds={categoryId ? [categoryId] : []}
              onSelect={onSelectCategory}
              onRemove={onRemoveCategory}
              placeholder="Selecionar categoria..."
              inputClassName="w-full h-10 px-3 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>
        )}

        {editableParentPendencies.some((p) => p.type === 'ncm') && (
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-400 tracking-wider flex items-center gap-1">
              <i className="bi bi-exclamation-circle" /> NCM
            </label>
            <input
              type="text"
              value={ncm}
              onChange={(e) => onChangeNcm(e.target.value)}
              placeholder="Ex: 9403.50.00"
              className="w-full h-10 px-3 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>
        )}

        {editableParentPendencies.some((p) => p.type === 'price') && (
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-400 tracking-wider flex items-center gap-1">
              <i className="bi bi-exclamation-circle" /> Preço de Venda
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                R$
              </span>
              <input
                type="number"
                step="0.01"
                value={price}
                onChange={(e) => onChangePrice(e.target.value)}
                placeholder="0,00"
                className="w-full h-10 pl-9 pr-3 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>
            {variationsCount > 0 && (
              <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                💡 Definir aqui aplicará às {variationsCount} variações sincronizadas.
              </span>
            )}
          </div>
        )}
      </div>

      {sharedAttributePendencies.length > 0 && (
        <div className="mt-2 pt-2 border-t border-amber-200/60 dark:border-amber-900/30 space-y-2">
          {sharedAttributePendencies.map((shared) => (
            <div
              key={shared.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/70 dark:bg-slate-900/70 p-2.5 rounded-xl border border-amber-100 dark:border-amber-900/30"
            >
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {shared.attributeName}
                </p>
                <p className="text-[11px] font-medium text-purple-600 dark:text-purple-400">
                  ✨ Definir aqui resolverá {shared.resolvesVariationsCount} variações.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-44">
                  <VariationAttributeValueInput
                    attributeId={shared.attributeId}
                    attributeName={shared.attributeName}
                    value=""
                    registeredValues={[]}
                    dataType={shared.attributeDataType}
                    unit={shared.attributeUnit}
                    onChange={(val) => onApplySharedAttribute(shared.attributeName!, val)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
