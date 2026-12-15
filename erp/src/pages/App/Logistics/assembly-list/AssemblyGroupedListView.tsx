import React from 'react';
import type Order from '@/pages/types/order.type';
import type { ShowcaseAssembly } from '@/pages/utils/showcaseAssemblyService';
import { buildAssemblyListSections } from './assemblyListUtils';

interface AssemblyGroupedListViewProps {
  loading: boolean;
  filteredAssemblies: any[];
  todayKey: string;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (key: string) => void;
  onSelectOrder: (order: Order) => void;
  onEditShowcase: (assembly: ShowcaseAssembly) => void;
  onDeleteShowcase: (id: string) => void;
}

/** Lista de montagens agrupada por data com seções colapsáveis e ações de pedido/mostruário. */
export const AssemblyGroupedListView: React.FC<AssemblyGroupedListViewProps> = ({
  loading,
  filteredAssemblies,
  todayKey,
  collapsedSections,
  onToggleSection,
  onSelectOrder,
  onEditShowcase,
  onDeleteShowcase,
}) => {
  const sections = buildAssemblyListSections(filteredAssemblies, todayKey);

  return (
    <div className="w-full space-y-4">
      {loading ? (
        <div className="flex items-center justify-center gap-3 py-16 text-sm font-semibold text-slate-500 dark:text-slate-400">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Carregando montagens...
        </div>
      ) : sections.length === 0 ? (
        <div className="py-16 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
          Nenhuma montagem agendada para hoje ou próximos dias.
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => {
            const isCollapsed = collapsedSections[section.key] ?? section.key !== todayKey;
            return (
              <section key={section.key} className="space-y-2">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => onToggleSection(section.key)}
                  className="sticky top-0 z-10 flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-left shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    <i className="bi bi-calendar3 text-blue-600 dark:text-blue-400" />
                    <span className="truncate">{section.title}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {section.count} {section.count === 1 ? 'montagem' : 'montagens'}
                    </span>
                    <i
                      className={`bi ${isCollapsed ? 'bi-chevron-right' : 'bi-chevron-down'} text-blue-600 dark:text-blue-400`}
                    />
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="space-y-2">
                    {section.items.map((item: any) => {
                      if (item.origin === 'order') {
                        const quantity = Number(item.item?.quantity || item.item?.qty || 1);
                        const productName = `${quantity > 1 ? `${quantity}x ` : ''}${item.title}`;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectOrder(item.fullData as Order)}
                            aria-label={`Abrir pedido: ${productName} — ${item.customerName}`}
                            className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-opacity hover:opacity-80 ${
                              item.isOutside
                                ? 'border-red-300 bg-red-100 text-red-950 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100'
                                : 'border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100'
                            }`}
                          >
                            <span className="min-w-0 flex-1 text-sm leading-5">
                              <span className="font-extrabold">{productName}</span>
                              <span className="font-semibold text-slate-600 dark:text-slate-300">
                                {' '}
                                — {item.customerName}
                              </span>
                            </span>
                            <i className="bi bi-chevron-right shrink-0 text-sm text-slate-500 dark:text-slate-400" />
                          </button>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 dark:border-rose-900 dark:bg-rose-950/40"
                        >
                          <button
                            type="button"
                            onClick={() => onEditShowcase(item.fullData)}
                            className="min-w-0 flex-1 text-left text-sm text-slate-800 dark:text-slate-100"
                          >
                            <span className="font-extrabold">
                              {Number(item.items?.[0]?.quantity || 1) > 1
                                ? `${item.items[0].quantity}x `
                                : ''}
                              {item.title}
                            </span>
                            <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                              — Mostruário
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditShowcase(item.fullData)}
                            aria-label="Editar montagem de mostruário"
                            className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-blue-600 dark:hover:bg-slate-800"
                          >
                            <i className="bi bi-pencil-square" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteShowcase(item.id)}
                            aria-label="Excluir montagem de mostruário"
                            className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-red-600 dark:hover:bg-slate-800"
                          >
                            <i className="bi bi-trash" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
