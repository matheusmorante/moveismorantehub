import React from 'react';
import type { AcademyModule, AcademyModuleProgress } from '../types';
import { availableLessons, groupLessons } from '../academyCourse';
import { AcademyProgressBar } from './AcademyProgressBar';

interface AcademyModuleRowProps {
  module: AcademyModule;
  progress: AcademyModuleProgress;
  unreadRuleCount: number;
  onSelect: () => void;
}

export function AcademyModuleRow({ module, progress, unreadRuleCount, onSelect }: AcademyModuleRowProps) {
  const lessons = availableLessons(module);
  const groups = groupLessons(module).filter(({ lessons }) => lessons.some((item) => !item.inPreparation));
  const minutes = lessons.reduce((sum, lesson) => sum + lesson.durationMinutes, 0);
  const { completedCount, totalCount, percentage, isComplete } = progress;
  return (
    <button
      type="button"
      onClick={onSelect}
      className="academy-theme-row group w-full text-left hover:bg-slate-50 dark:hover:bg-slate-800/70"
    >
      <span className={`grid h-11 w-11 place-items-center rounded-xl text-xl ${module.accentBgClass} ${module.accentTextClass}`}>
        <i className={`bi ${module.icon}`} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15px] font-bold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-300">
            {module.title}
          </span>
          {unreadRuleCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {unreadRuleCount === 1 ? '1 regra nova' : `${unreadRuleCount} regras novas`}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-300">
          {module.subtitle}
        </span>
      </span>
      <span className="academy-theme-meta text-xs leading-5 text-slate-600 dark:text-slate-400">
        <span>{groups.length} {groups.length === 1 ? 'módulo' : 'módulos'} · {minutes} min</span>
      </span>
      <span className="academy-theme-progress space-y-1.5">
        <span className="flex justify-between gap-1 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
          <span>{completedCount} de {totalCount} {totalCount === 1 ? 'tópico' : 'tópicos'}</span>
          <span>{percentage}%</span>
        </span>
        <AcademyProgressBar value={percentage} label={`Progresso em ${module.title}`} heightClass="h-1.5" complete={isComplete} />
      </span>
      <i aria-hidden="true" className={`academy-theme-arrow bi ${isComplete ? 'bi-check-circle-fill text-emerald-600' : 'bi-chevron-right text-slate-400 group-hover:text-blue-600'}`} />
    </button>
  );
}

export default AcademyModuleRow;
