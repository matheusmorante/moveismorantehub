import React from 'react';
import type Product from '../../../pages/types/product.type';
import type { Variation } from '../../../pages/types/product.type';
import DropdownPortal from '../../shared/DropdownPortal';
import TruncatedProductTitle from '../../display/TruncatedProductTitle';
import { getVariationDisplayName } from '../productAutocompleteUtils';
import { resolveProductAutocompleteDisplayPrice } from '../../../../../shared-utils/productAutocompleteDisplayPrice';
import {
  hasProductAutocompleteTerm,
  PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS,
} from '../../../../../shared-utils/productAutocompleteFormSchema';

export interface ProductSuggestionEntry {
  product: Product;
  variation?: Variation;
}

interface ProductAutocompleteDropdownProps {
  anchorRef: React.RefObject<HTMLDivElement>;
  suggestionListRef: React.RefObject<HTMLDivElement>;
  isOpen: boolean;
  onClose: () => void;
  query: string;
  isLoading: boolean;
  searchError: string | null;
  suggestions: ProductSuggestionEntry[];
  maxSuggestions: number;
  preventBlurOnSelect: boolean;
  onlyName: boolean;
  clearOnSelect: boolean;
  isCurrentSuggestion: (item: ProductSuggestionEntry) => boolean;
  onSelect: (product: Product, variation?: Variation) => void;
  onChange?: (value: string) => void;
  setQuery: (value: string) => void;
  setShowSuggestions: (open: boolean) => void;
  onEditClick?: (product: Product, variation?: Variation) => void;
}

export const ProductAutocompleteDropdown: React.FC<ProductAutocompleteDropdownProps> = ({
  anchorRef,
  suggestionListRef,
  isOpen,
  onClose,
  query,
  isLoading,
  searchError,
  suggestions,
  maxSuggestions,
  preventBlurOnSelect,
  onlyName,
  clearOnSelect,
  isCurrentSuggestion,
  onSelect,
  onChange,
  setQuery,
  setShowSuggestions,
  onEditClick,
}) => (
  <DropdownPortal anchorRef={anchorRef} isOpen={isOpen} onClose={onClose}>
    <div
      ref={suggestionListRef}
      className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-2xl max-h-72 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200 divide-y divide-slate-100 dark:divide-slate-800/50"
    >
      {!hasProductAutocompleteTerm(query) ? (
        <div className="px-4 py-5 text-center text-xs font-bold text-slate-400">
          Digite pelo menos três caracteres para buscar.
        </div>
      ) : isLoading ? (
        <div className="flex items-center justify-center gap-2 px-4 py-5 text-xs font-bold text-slate-400">
          <i className="bi bi-arrow-repeat animate-spin" />
          Buscando produtos...
        </div>
      ) : !searchError && suggestions.length === 0 ? (
        <div className="px-4 py-5 text-center text-xs font-bold text-slate-400">
          Nenhum produto encontrado para esta busca.
        </div>
      ) : (
        suggestions
          .slice(0, Math.min(maxSuggestions, PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS))
          .map((item, index) => {
            const { product: p, variation: v } = item;
            const isComposition =
              p.itemType === 'composition' ||
              Boolean((p as any).isComposition || p.isCombo || (p as any).is_combo);
            const fullName = getVariationDisplayName(p, v);
            const displayCode = v?.sku || p.code || '';
            const displayPrice = resolveProductAutocompleteDisplayPrice({
              parentPromoPrice: p.promoPrice,
              parentUnitPrice: p.unitPrice,
              variationPromoPrice: v?.promoPrice,
              variationUnitPrice: v?.unitPrice,
            });
            const displayStock = v ? (v.stock ?? 0) : (p.stock ?? 0);

            return (
              <button
                key={`${p.id}-${v?.id || 'base'}-${index}`}
                type="button"
                onMouseDown={preventBlurOnSelect ? (event) => event.preventDefault() : undefined}
                onClick={() => {
                  if (!isCurrentSuggestion(item)) return;
                  onSelect(p, v);
                  if (clearOnSelect) {
                    setQuery('');
                    onChange?.('');
                  } else {
                    setQuery(fullName);
                  }
                  setShowSuggestions(false);
                }}
                className={`w-full px-4 py-2.5 text-left transition-all flex items-center justify-between gap-3 group ${
                  isComposition
                    ? 'bg-blue-50 text-blue-950 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-100 dark:hover:bg-blue-900/60'
                    : 'hover:bg-emerald-50/70 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex flex-col min-w-0 flex-1">
                  <TruncatedProductTitle
                    fullName={fullName}
                    displayName={fullName}
                    query={query}
                    className="block whitespace-normal break-words text-xs font-bold text-slate-800 transition-colors dark:text-slate-100 dark:group-hover:text-emerald-400 group-hover:text-emerald-600"
                  />
                  {!onlyName && displayCode && (
                    <span className="text-[10px] font-mono text-slate-400">
                      Cód: {displayCode}
                    </span>
                  )}
                </div>

                {!onlyName && (
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-black text-blue-600 dark:text-blue-400 font-sans">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(displayPrice)}
                    </span>
                    {isComposition ? (
                      <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-900/60 dark:text-blue-200">
                        Composto
                      </span>
                    ) : onEditClick ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditClick(p, v);
                        }}
                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-md transition-colors"
                        title="Editar produto/variação"
                      >
                        <i className="bi bi-pencil-square text-sm" />
                      </button>
                    ) : (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          displayStock > 0
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            : 'bg-red-50 dark:bg-red-900/30 text-red-500'
                        }`}
                      >
                        {displayStock > 0 ? `${displayStock} un` : 'Sem estoque'}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })
      )}
    </div>
  </DropdownPortal>
);
