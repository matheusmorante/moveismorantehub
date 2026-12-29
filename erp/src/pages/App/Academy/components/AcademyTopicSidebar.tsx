import React, { useEffect, useMemo, useState } from 'react';
import type { AcademyModule, AcademyModuleProgress } from '../types';
import { groupLessons } from '../academyCourse';
import { AcademyProgressBar } from './AcademyProgressBar';

interface AcademyTopicSidebarProps {
  theme: AcademyModule;
  progress: AcademyModuleProgress;
  selectedLessonId: string;
  completedLessonIds: readonly string[];
  backLabel?: string;
  onBackToThemes: () => void;
  onSelectLesson: (lessonId: string) => void;
}

export function AcademyTopicSidebar({
  theme, progress, selectedLessonId, completedLessonIds, backLabel, onBackToThemes, onSelectLesson,
}: AcademyTopicSidebarProps) {
  const [showTopics, setShowTopics] = useState(false);
  const groups = useMemo(() => groupLessons(theme), [theme]);
  const activeGroupName = groups.find((group) => group.lessons.some((lesson) => lesson.id === selectedLessonId))?.name;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    activeGroupName ? { [activeGroupName]: true } : {},
  );

  useEffect(() => {
    if (!activeGroupName) return;
    setOpenGroups((current) => (current[activeGroupName] ? current : { ...current, [activeGroupName]: true }));
  }, [activeGroupName, theme.id]);

  return (
    <aside data-open={showTopics} aria-label={`Sumário de ${theme.title}`}
      className="academy-sidebar rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="academy-sidebar-header space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={onBackToThemes}
            className="inline-flex min-h-8 items-center gap-2 text-[13px] font-semibold text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-300">
            <i className="bi bi-arrow-left" aria-hidden="true" />{backLabel ?? 'Todos os temas'}
          </button>
          <button type="button" aria-expanded={showTopics} aria-controls="academy-topics"
            onClick={() => setShowTopics((open) => !open)}
            className="academy-toggle-topics inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-[13px] font-semibold dark:border-slate-700">
            Sumário
            <span className="text-xs font-medium tabular-nums">
              <span className="sr-only">Tópicos concluídos </span>{progress.completedCount}/{progress.totalCount}
            </span>
            <i aria-hidden="true" className={`bi ${showTopics ? 'bi-chevron-up' : 'bi-chevron-down'}`} />
          </button>
        </div>
        <div className="academy-theme-identity flex items-center gap-3">
          <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${theme.accentBgClass} ${theme.accentTextClass}`} aria-hidden="true">
            <i className={`bi ${theme.icon} text-lg`} />
          </div>
          <div>
            <h2 className="text-base font-bold leading-tight text-slate-900 dark:text-white">{theme.title}</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {progress.completedCount} de {progress.totalCount} tópicos · {progress.percentage}%
            </p>
          </div>
        </div>
        <AcademyProgressBar value={progress.percentage} label={`Progresso de ${theme.title}`}
          heightClass="h-1.5" complete={progress.isComplete} />
      </div>
      <div id="academy-topics" className="academy-topics" data-open={showTopics}>
        <nav aria-label="Módulos e tópicos" className="divide-y divide-slate-100 border-t border-slate-100 px-2 dark:divide-slate-800 dark:border-slate-800">
          {groups.map((group, groupIndex) => {
            const available = group.lessons.filter((lesson) => !lesson.inPreparation);
            const done = available.filter((lesson) => completedLessonIds.includes(lesson.id)).length;
            const isOpen = Boolean(openGroups[group.name]);
            return (
              <details
                key={`${theme.id}:${group.name}`}
                open={isOpen}
                onToggle={(event) => {
                  const nextOpen = event.currentTarget.open;
                  setOpenGroups((current) => (current[group.name] === nextOpen ? current : { ...current, [group.name]: nextOpen }));
                }}
                className="academy-accordion py-1.5"
              >
                <summary className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-2.5 text-[13px] font-bold leading-5 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-400">
                    <span className="sr-only">Módulo </span>{String(groupIndex + 1).padStart(2, '0')}
                  </span>
                  <span className="flex-1">{group.name}</span>
                  {available.length > 0 && <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{done}/{available.length}</span>}
                  <i className="bi bi-chevron-down academy-chevron text-xs" aria-hidden="true" />
                </summary>
                <ul className="mb-1 space-y-1">
                  {group.lessons.map((lesson) => {
                    const current = lesson.id === selectedLessonId;
                    const completed = !lesson.inPreparation && completedLessonIds.includes(lesson.id);
                    return (
                      <li key={lesson.id}>
                        <button type="button" aria-current={current ? 'page' : undefined}
                          onClick={() => { setShowTopics(false); onSelectLesson(lesson.id); }}
                          className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left ${
                            current ? 'bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100'
                              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}>
                          <i aria-hidden="true" className={`bi shrink-0 text-sm ${
                            completed ? 'bi-check-circle-fill text-emerald-600 dark:text-emerald-400'
                              : lesson.inPreparation ? 'bi-clock text-slate-500 dark:text-slate-400'
                                : current ? 'bi-play-circle-fill text-blue-600 dark:text-blue-300' : 'bi-circle text-slate-400'
                          }`} />
                          <span>
                            <span className="block text-[13px] font-semibold leading-5">{lesson.title}</span>
                            <span className="mt-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                              {completed && <span className="sr-only">Concluído. </span>}
                              {lesson.inPreparation ? 'Em preparação' : `${lesson.durationMinutes} min`}
                              {!lesson.inPreparation && ` · ${lesson.slides.length} ${lesson.slides.length === 1 ? 'seção' : 'seções'}`}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </nav>
        {theme.resourceLink && (
          <a href={theme.resourceLink.href} target={theme.resourceLink.external ? '_blank' : undefined}
            rel={theme.resourceLink.external ? 'noopener noreferrer' : undefined}
            className="m-2 flex items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-xs font-semibold leading-5 text-blue-800 hover:underline dark:bg-slate-800 dark:text-blue-300">
            <i className="bi bi-file-earmark-pdf-fill text-base text-rose-500" aria-hidden="true" />
            {theme.resourceLink.label}
          </a>
        )}
      </div>
    </aside>
  );
}

export default AcademyTopicSidebar;
