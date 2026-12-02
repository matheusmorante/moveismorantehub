import { Drill } from '@/components/shared/DrillIcon';
import {
  OPERATION_ITEM_COLUMN_GAP,
  OPERATION_ITEM_COLUMN_WIDTH,
  operationItemAssembly,
  type OperationCardItems,
} from '../../../../../../../shared-utils/orders/operationCardItems';

export function CardItemsList({
  content,
  title = 'Itens do pedido',
}: {
  content: OperationCardItems;
  title?: string;
}) {
  const { rows, units, legend } = content;
  if (!rows.length) return null;

  return (
    <section aria-label={title} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-900 dark:text-slate-100">{title}</h3>
        <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
          {units} {units === 1 ? 'unidade' : 'unidades'}
        </span>
      </div>

      <ul
        className="grid gap-y-1.5"
        style={{
          gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${OPERATION_ITEM_COLUMN_WIDTH}px), 1fr))`,
          columnGap: OPERATION_ITEM_COLUMN_GAP,
        }}
      >
        {rows.map((row) => {
          const { color, label } = operationItemAssembly[row.assembly];
          return (
            <li key={row.key} className="relative flex min-w-0 items-start gap-2 py-1 pl-3">
              <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 rounded-full" style={{ backgroundColor: color }} />
              <span className="shrink-0 tabular-nums text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100">
                {row.quantity}×
              </span>
              <div className="min-w-0 flex-1 break-words">
                <p className="text-sm font-medium leading-5 text-slate-900 dark:text-slate-100">{row.description}</p>
                {row.details && <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">{row.details}</p>}
                <span className="sr-only">{label}</span>
              </div>
              {row.assembly !== 'none' && <Drill aria-hidden="true" size={14} className="mt-0.5" fill={color} />}
            </li>
          );
        })}
      </ul>

      <ul aria-label="Legenda de montagem" className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
        {legend.map((kind) => {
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
    </section>
  );
}
