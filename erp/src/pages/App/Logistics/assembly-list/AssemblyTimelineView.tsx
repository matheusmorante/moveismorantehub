import React from 'react';
import type { ShowcaseAssembly } from '@/pages/utils/showcaseAssemblyService';
import AssemblyCard from '../components/AssemblyCard';
import { formatTimelineDateHeading, groupAssembliesForTimeline } from './assemblyListUtils';

interface AssemblyTimelineViewProps {
  loading: boolean;
  filteredAssemblies: any[];
  isStandalone: boolean;
  onEditShowcase: (assembly: ShowcaseAssembly) => void;
  onDeleteShowcase: (id: string) => void;
}

/** Linha do tempo em tempo real para o painel standalone de montagem no depósito. */
export const AssemblyTimelineView: React.FC<AssemblyTimelineViewProps> = ({
  loading,
  filteredAssemblies,
  isStandalone,
  onEditShowcase,
  onDeleteShowcase,
}) => {
  if (loading) {
    return (
      <div className="space-y-12 max-w-[95%] mx-auto py-6">
        {Array(3)
          .fill(0)
          .map((_, index) => (
            <div key={index} className="space-y-6">
              <div className="h-16 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-100 dark:border-slate-800 animate-pulse" />
              <div className="relative border-l-2 border-slate-100 dark:border-slate-800 ml-3 pl-12 space-y-8">
                <div className="p-8 bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 h-48 animate-pulse relative">
                  <div className="absolute -left-[59px] top-8 w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 border-4 border-white dark:border-slate-900" />
                </div>
              </div>
            </div>
          ))}
      </div>
    );
  }

  if (filteredAssemblies.length === 0) {
    return (
      <div className="py-24 text-center flex flex-col items-center justify-center">
        <i className="bi bi-calendar-x text-5xl mb-4 text-slate-300 dark:text-slate-700" />
        <p className="text-sm font-black uppercase tracking-widest text-slate-300 dark:text-slate-700">
          Nenhuma montagem agendada
        </p>
        <p className="text-[10px] font-bold uppercase tracking-tighter text-slate-300 dark:text-slate-700 mt-1">
          Todas as tarefas de montagem foram concluídas ou não há agendamentos.
        </p>
      </div>
    );
  }

  const { grouped, sortedKeys } = groupAssembliesForTimeline(filteredAssemblies);

  return (
    <div className="max-w-[95%] mx-auto py-2 space-y-12">
      {sortedKeys.map((dateKey) => (
        <div key={dateKey} id={`timeline-date-${dateKey}`} className="space-y-8">
          <div className="sticky top-0 z-20 flex items-center gap-6 mb-12 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl px-8 py-6 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-premium-sm">
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-[0.3em]">
                {dateKey === 'sem-data'
                  ? 'Sem data'
                  : new Date(`${dateKey}T00:00:00`).toLocaleDateString('pt-BR', {
                      weekday: 'long',
                    })}
              </span>
              <h3 className="text-3xl font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight">
                {formatTimelineDateHeading(dateKey, grouped[dateKey])}
              </h3>
            </div>
            <div className="h-px flex-1 bg-gradient-to-r from-slate-200 to-transparent dark:from-slate-800" />
            <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 text-[10px] font-black text-slate-400 uppercase tracking-widest">
              {grouped[dateKey].length}{' '}
              {grouped[dateKey].length === 1 ? 'Montagem' : 'Montagens'}
            </div>
          </div>

          <div className="relative border-l-2 border-slate-100 dark:border-slate-800 ml-3">
            {grouped[dateKey].map((item: any, idx: number) => (
              <AssemblyCard
                key={item.id + idx}
                item={item}
                idx={idx}
                isStandalone={isStandalone}
                handleEditShowcase={onEditShowcase}
                handleDeleteShowcase={onDeleteShowcase}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
