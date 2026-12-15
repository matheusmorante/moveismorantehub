import type React from 'react';
import { VariationAttributeValueInput } from '../../../components/variationTabs/VariationAttributeValueInput';
import type {
  ProductPendency,
  ReconciliationVariationItem,
} from '../../types/reconciliation.types';

interface ReconciliationVariationPendenciesListProps {
  readonly variations: readonly ReconciliationVariationItem[];
  readonly allPendencies: readonly ProductPendency[];
  readonly activeVariationPendencies: readonly ProductPendency[];
  readonly onUpdateAttribute: (variationId: string, attrName: string, newValue: string) => void;
  readonly onChangeVariationPrice: (variationId: string, price: number) => void;
}

/** Renders per-variation pending attribute and pricing editors for reconciliation. */
export const ReconciliationVariationPendenciesList: React.FC<
  ReconciliationVariationPendenciesListProps
> = ({
  variations,
  allPendencies,
  activeVariationPendencies,
  onUpdateAttribute,
  onChangeVariationPrice,
}) => (
  <div className="space-y-2.5">
    <div className="flex items-center justify-between">
      <span className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-widest">
        Variações do Produto ({variations.length})
      </span>
    </div>

    <div className="space-y-2">
      {variations.map((v, vIdx) => {
        const varPendencies = allPendencies.filter(
          (p) => p.level === 'variation' && p.variationId === v.id
        );
        const isVariationValid = !activeVariationPendencies.some(
          (pendency) => pendency.variationId === v.id
        );

        return (
          <div
            key={v.id || vIdx}
            className={`rounded-2xl border p-3 transition-all ${
              isVariationValid
                ? 'bg-slate-50/50 dark:bg-slate-950/20 border-slate-100 dark:border-slate-800/60'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                  {v.name || `Variação #${vIdx + 1}`}
                </span>
                <span className="text-[10px] font-mono text-slate-400">{v.sku}</span>
              </div>

              {isVariationValid ? (
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <i className="bi bi-check2" /> Válida
                </span>
              ) : (
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <i className="bi bi-exclamation-triangle" /> {varPendencies.length} pendente(s)
                </span>
              )}
            </div>

            {varPendencies.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {varPendencies.map((pend) => {
                  if (pend.type === 'category_attribute' || pend.type === 'incomplete_attribute') {
                    const currentAttr = (v.attributes || []).find(
                      (a) =>
                        a.name.toLowerCase().trim() ===
                        (pend.attributeName || '').toLowerCase().trim()
                    );

                    return (
                      <div key={pend.id} className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                          <i className="bi bi-asterisk text-purple-500 text-[8px]" />
                          {pend.attributeName || pend.label}
                        </label>
                        <VariationAttributeValueInput
                          attributeId={pend.attributeId}
                          attributeName={pend.attributeName}
                          value={currentAttr?.value || ''}
                          registeredValues={[]}
                          dataType={pend.attributeDataType || 'list'}
                          unit={pend.attributeUnit}
                          onChange={(val) =>
                            onUpdateAttribute(v.id, pend.attributeName || pend.label, val)
                          }
                        />
                      </div>
                    );
                  }

                  if (pend.type === 'variation_price') {
                    return (
                      <div key={pend.id} className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          Preço da Variação
                        </label>
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                            R$
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            value={v.price || ''}
                            onChange={(e) => onChangeVariationPrice(v.id, Number(e.target.value))}
                            placeholder="0,00"
                            className="w-full h-8 pl-8 pr-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>
                    );
                  }

                  return null;
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
);
