import type React from 'react';
import type {
  ChannelRequirementCheck,
  ProductChannelsReadinessSummary,
} from '../../../../../../../../shared-utils/productChannelsReadinessRules';

const RequirementListItem: React.FC<{
  readonly item: ChannelRequirementCheck;
  readonly accent: 'erp' | 'catalog';
  readonly onSelect: (fieldKey: string) => void;
}> = ({ item, accent, onSelect }) => {
  const readyColor =
    accent === 'erp'
      ? 'text-blue-600 dark:text-blue-400'
      : 'text-emerald-600 dark:text-emerald-400';

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item.fieldKey)}
        className="w-full flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer group/item"
      >
        <div className="flex items-center gap-2 min-w-0">
          <i
            className={`bi shrink-0 ${
              item.ready
                ? `bi-check-circle-fill ${readyColor}`
                : accent === 'erp'
                  ? 'bi-x-circle-fill text-amber-500'
                  : 'bi-x-circle-fill text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span
            className={`text-xs font-bold truncate ${
              item.ready
                ? accent === 'erp'
                  ? 'text-blue-800 dark:text-blue-300'
                  : 'text-emerald-800 dark:text-emerald-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {item.label}
          </span>
        </div>
        <i
          className="bi bi-arrow-right-short shrink-0 text-slate-400 group-hover/item:translate-x-0.5 transition-transform"
          aria-hidden="true"
        />
      </button>
    </li>
  );
};

interface SectionProps {
  readonly summary: ProductChannelsReadinessSummary;
  readonly productStatus?: string | null;
  readonly requirementsStatus: 'idle' | 'loading' | 'ready' | 'error';
  readonly onSelectItem: (fieldKey: string) => void;
}

/** Renders per-variation or global ERP and Digital Catalog requirement lists inside Canais modal. */
export const ProductChannelsReadinessSections: React.FC<SectionProps> = ({
  summary,
  productStatus,
  requirementsStatus,
  onSelectItem,
}) => {
  const erpReadyVariationsCount = summary.variations.filter((v) => v.erpReady).length;
  const catalogReadyVariationsCount = summary.variations.filter((v) => v.catalogReady).length;

  if (summary.isMultiVariation) {
    return (
      <>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 flex flex-wrap items-center gap-2">
          {summary.showErpChannel && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
              ERP: {erpReadyVariationsCount}/{summary.variations.length} prontas
            </span>
          )}
          {summary.showCatalogChannel && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              Catálogo: {catalogReadyVariationsCount}/{summary.variations.length} prontas
            </span>
          )}
          {requirementsStatus === 'loading' && (
            <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              Validando requisitos da categoria...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {summary.variations.map((variation) => (
            <section
              key={variation.key}
              aria-label={`Requisitos dos canais para ${variation.label}`}
              className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/30 p-3.5 space-y-3 shadow-sm"
            >
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 break-words">
                  {variation.label}
                </h4>
                {variation.sku && (
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    SKU: {variation.sku}
                  </p>
                )}
              </div>

              {summary.showErpChannel && (
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      ERP Interno
                    </span>
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                        variation.erpReady
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                          : 'bg-amber-400 text-[#3b1900]'
                      }`}
                    >
                      {variation.erpReady ? 'Pronto' : 'Pendente'}
                    </span>
                  </div>
                  <ul className="space-y-0.5">
                    {variation.erpItems.map((item) => (
                      <RequirementListItem key={item.id} item={item} accent="erp" onSelect={onSelectItem} />
                    ))}
                  </ul>
                </div>
              )}

              {summary.showCatalogChannel && (
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      Catálogo Digital
                    </span>
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                        variation.catalogReady
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {variation.catalogReady ? 'Pronto' : 'Pendente'}
                    </span>
                  </div>
                  <ul className="space-y-0.5">
                    {variation.catalogItems.map((item) => (
                      <RequirementListItem key={item.id} item={item} accent="catalog" onSelect={onSelectItem} />
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))}
        </div>
      </>
    );
  }

  return (
    <div
      className={`grid grid-cols-1 ${
        summary.showErpChannel && summary.showCatalogChannel ? 'md:grid-cols-2' : ''
      } gap-4`}
    >
      {summary.showErpChannel && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/30 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
              ERP Interno
            </span>
            <span
              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                summary.erpReady
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                  : 'bg-amber-400 text-[#3b1900]'
              }`}
            >
              {summary.erpStatusLabel}
            </span>
          </div>
          <ul className="space-y-1">
            {summary.erpItems.map((item) => (
              <RequirementListItem key={item.id} item={item} accent="erp" onSelect={onSelectItem} />
            ))}
          </ul>
        </section>
      )}

      {summary.showCatalogChannel && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/30 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Catálogo Digital
            </span>
            <span
              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                productStatus === 'published' || summary.catalogReady
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
              }`}
            >
              {summary.catalogStatusLabel}
            </span>
          </div>
          {requirementsStatus === 'loading' && (
            <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              Validando requisitos obrigatórios da categoria...
            </p>
          )}
          <ul className="space-y-1">
            {summary.catalogItems.map((item) => (
              <RequirementListItem key={item.id} item={item} accent="catalog" onSelect={onSelectItem} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
