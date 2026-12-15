import type React from 'react';
import type { ReconciliationProductItem } from '../types/reconciliation.types';
import { ReconciliationParentPendenciesSection } from './card/ReconciliationParentPendenciesSection';
import { ReconciliationVariationPendenciesList } from './card/ReconciliationVariationPendenciesList';
import {
  type SaveReconciliationProductFn,
  useReconciliationProductCardState,
} from './card/useReconciliationProductCardState';

interface Props {
  product: ReconciliationProductItem;
  isSelected: boolean;
  onToggleSelect: (checked: boolean) => void;
  onSaveProduct: SaveReconciliationProductFn;
}

/** Inline card displaying and saving pending metadata corrections for a product and its variations. */
export const ReconciliationProductCard: React.FC<Props> = ({
  product,
  isSelected,
  onToggleSelect,
  onSaveProduct,
}) => {
  const card = useReconciliationProductCardState(product, onSaveProduct);

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-3xl border transition-all shadow-sm overflow-hidden ${
        isSelected
          ? 'border-purple-300 dark:border-purple-800 ring-2 ring-purple-500/20'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={(e) => onToggleSelect(e.target.checked)}
            className="mt-1 w-4 h-4 rounded text-purple-600 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 focus:ring-purple-500 cursor-pointer"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 truncate max-w-md">
                {product.name}
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold">
                {product.code || product.sku || 'S/ CÓDIGO'}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-slate-500">
              {product.category && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  <i className="bi bi-tag text-purple-500" /> {product.category}
                </span>
              )}
              {product.people?.tradeName && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  <i className="bi bi-truck text-blue-500" /> {product.people.tradeName}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
          {card.totalActivePendencies > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-black uppercase tracking-wider">
              <i className="bi bi-exclamation-triangle-fill text-amber-500" />
              {card.totalActivePendencies} {card.totalActivePendencies === 1 ? 'pendência' : 'pendências'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              <i className="bi bi-check-circle-fill text-emerald-500" />
              Concluído
            </span>
          )}

          {card.hasChanges && (
            <button
              type="button"
              onClick={card.handleSave}
              disabled={card.isSaving || card.uncertain}
              className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              {card.isSaving ? (
                <>
                  <i className="bi bi-arrow-repeat animate-spin" aria-hidden="true" />
                  <span aria-live="polite">Salvando...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-check2" aria-hidden="true" />
                  Salvar
                </>
              )}
            </button>
          )}

          {card.variations.length > 0 && (
            <button
              type="button"
              onClick={() => card.setIsExpanded(!card.isExpanded)}
              className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={card.isExpanded ? 'Recolher variações' : 'Ver variações'}
            >
              <i className={`bi bi-chevron-${card.isExpanded ? 'up' : 'down'} text-xs`} />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {(card.saveError || card.supplierSearch.searchError) && (
          <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
            {card.saveError || card.supplierSearch.searchError}
          </div>
        )}

        <ReconciliationParentPendenciesSection
          editableParentPendencies={card.editableParentPendencies}
          sharedAttributePendencies={card.sharedAttributePendencies}
          variationsCount={card.variations.length}
          supplierSearch={card.supplierSearch}
          supplierId={card.supplierId}
          categoryId={card.categoryId}
          ncm={card.ncm}
          price={card.price}
          disabled={card.isSaving || card.uncertain}
          onSelectSupplier={card.handleSelectSupplier}
          onSelectCategory={card.handleSelectCategory}
          onRemoveCategory={card.handleRemoveCategory}
          onChangeNcm={card.handleChangeNcm}
          onChangePrice={card.handleChangePrice}
          onApplySharedAttribute={card.handleApplySharedAttribute}
        />

        {card.isExpanded && card.variations.length > 0 && (
          <ReconciliationVariationPendenciesList
            variations={card.variations}
            allPendencies={product.pendencies}
            activeVariationPendencies={card.activeVariationPendencies}
            onUpdateAttribute={card.handleUpdateVariationAttribute}
            onChangeVariationPrice={card.handleChangeVariationPrice}
          />
        )}
      </div>
    </div>
  );
};
