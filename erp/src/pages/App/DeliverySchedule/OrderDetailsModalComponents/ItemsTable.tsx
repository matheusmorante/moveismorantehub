import { PackageCheck } from 'lucide-react';
import { Drill } from '@/components/shared/DrillIcon';
import {
  resolveOrderItemHandling,
  splitThirdPartyAssemblerLabel,
} from '@/../../shared-utils/orderItemPresentation';
import {
  operationItemAssembly,
  presentOperationCardItems,
} from '@/../../shared-utils/orders/operationCardItems';
import { getSettings } from '@/pages/utils/settingsService';

interface ItemsTableProps {
  items: any[];
  fallbackHandling?: unknown;
  isReturn?: boolean;
  assemblyKind?: keyof typeof operationItemAssembly;
}

export const ItemsTable = ({
  items,
  fallbackHandling,
  isReturn = false,
  assemblyKind,
}: ItemsTableProps) => {
  const settings = getSettings();
  const handlingOptions = [
    ...(settings.deliveryHandlingOptions || []),
    ...(settings.pickupHandlingOptions || []),
  ];
  const operationItems = presentOperationCardItems(items || [], {
    handlingOptions,
    fallbackHandling,
    isReturn,
    assemblyKind,
  });

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-blue-600 dark:text-blue-400">
          <i className="bi bi-box-seam-fill" /> Lista de Itens
        </h3>
        <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
          {operationItems.units} {operationItems.units === 1 ? 'unidade' : 'unidades'}
        </span>
      </div>
      <div className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items?.map((item: any, idx: number) => {
          const row = operationItems.rows[idx];
          const assembly = operationItemAssembly[row?.assembly || 'none'];
          const handlingType = resolveOrderItemHandling(item);
          const handlingLabelParts = splitThirdPartyAssemblerLabel(handlingType);
          const qty = Number(item.quantity) || 1;
          const unitPrice = Number(item.unitPrice) || 0;
          const rawDiscount = Number(item.unitDiscount) || 0;
          const isPercentage = item.discountType === 'percentage';
          const fixedUnitDiscount = isPercentage ? (unitPrice * rawDiscount) / 100 : rawDiscount;
          const hasDiscount = fixedUnitDiscount > 0;
          const unitPriceWithDiscount = Math.max(0, unitPrice - fixedUnitDiscount);
          const grossTotal = unitPrice * qty;
          const netTotal = unitPriceWithDiscount * qty;

          return (
            <article
              key={idx}
              className="relative grid min-w-0 grid-cols-1 gap-3 py-4 pl-7 pr-4 transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/30 sm:pr-6 md:grid-cols-[minmax(0,1fr)_minmax(0,260px)] md:items-start md:gap-6"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-3 left-3 w-1 rounded-full"
                style={{ backgroundColor: assembly.color }}
              />
              <div className="relative min-w-0 pr-6">
                <div className="flex min-w-0 items-start gap-2">
                  <span className="shrink-0 text-sm font-semibold leading-5 tabular-nums text-slate-700 dark:text-slate-300">
                    {qty}×
                  </span>
                  <p className="min-w-0 break-words text-sm font-medium leading-5 text-slate-800 dark:text-slate-200">
                    {row?.description || item.description}
                  </p>
                </div>
                {row?.details && (
                  <p className="ml-7 break-words text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {row.details}
                  </p>
                )}
                {(item.isAssistanceItem || handlingType) && (
                  <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    {item.isAssistanceItem && (
                      <span className="rounded-lg border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-indigo-600 dark:border-indigo-900/30 dark:bg-indigo-900/20 dark:text-indigo-400">
                        Peça sob Assistência
                        {item.originalOrderId && ' (#' + item.originalOrderId.slice(-5) + ')'}
                      </span>
                    )}
                    {handlingType && (
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <PackageCheck
                          aria-hidden="true"
                          size={13}
                          className="shrink-0"
                          color={assembly.color}
                        />
                        <span className="break-words">
                          {handlingLabelParts.before}
                          {handlingLabelParts.emphasized && (
                            <strong className="font-extrabold">{handlingLabelParts.emphasized}</strong>
                          )}
                          {handlingLabelParts.after}
                        </span>
                      </span>
                    )}
                  </div>
                )}
                {row?.assembly !== 'none' && row && (
                  <Drill
                    aria-hidden="true"
                    size={14}
                    className="absolute right-0 top-0"
                    fill={assembly.color}
                  />
                )}
              </div>

              <div className="grid min-w-0 grid-cols-2 gap-3 md:gap-5">
                <div className="min-w-0 text-left md:text-right">
                  <p className="mb-1 text-[9px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Unitário
                  </p>
                  {hasDiscount ? (
                    <div className="flex min-w-0 flex-col md:items-end">
                      <span className="text-[11px] line-through text-slate-400 dark:text-slate-500">
                        {unitPrice.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                        {unitPriceWithDiscount.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {unitPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                  )}
                </div>

                <div className="min-w-0 text-right">
                  <p className="mb-1 text-[9px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Total
                  </p>
                  {hasDiscount ? (
                    <div className="flex flex-col items-end">
                      <span className="text-[11px] line-through text-slate-400 dark:text-slate-500">
                        {grossTotal.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                        {netTotal.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                      {grossTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                  )}
                </div>
              </div>
            </article>
          );
          })}
        </div>
        <ul aria-label="Legenda de montagem" className="mt-1 flex flex-wrap justify-between gap-x-4 gap-y-2 border-t border-slate-200 px-4 pt-2.5 dark:border-slate-700 sm:px-6">
          {operationItems.legend.map((kind) => {
            const { color, label } = operationItemAssembly[kind];
            return (
              <li key={kind} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                {kind === 'none' ? (
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />
                ) : <Drill aria-hidden="true" size={13} fill={color} />}
                {label}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
