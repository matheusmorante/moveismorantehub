import React, { useMemo, useState } from 'react';
import { ACADEMY_MODULES } from '../data';
import { getGlobalProgress, getModuleProgress } from '../academyProgressStorage';
import { availableLessons, findSlideExcerpt, getStudyPoint, keepCurrencyTogether, searchCourse } from '../academyCourse';
import type { AcademyProgressState, AcademyRuleUpdate } from '../types';
import { AcademyModuleRow } from './AcademyModuleRow';

interface LibraryProps {
  progress: AcademyProgressState;
  unreadUpdates: readonly AcademyRuleUpdate[];
  search: string;
  onOpen: (themeId: string, lessonId?: string, slideId?: string) => void;
  onReset: () => void;
}

function StudyOverview({ progress, onOpen }: Pick<LibraryProps, 'progress' | 'onOpen'>) {
  const { completedCount, totalCount, percentage } = getGlobalProgress(ACADEMY_MODULES, progress.completedLessonIds);
  const point = getStudyPoint(ACADEMY_MODULES, progress);
  const started = Boolean(progress.lastViewed || completedCount);
  return (
    <section className="academy-overview" aria-label="Seu treinamento">
      <div className="flex items-center gap-4">
        <div
          role="progressbar"
          aria-label="Progresso geral do curso"
          aria-valuenow={percentage}
          aria-valuetext={`${completedCount} de ${totalCount} tópicos concluídos`}
          className="relative grid h-[4.5rem] w-[4.5rem] shrink-0 place-items-center text-lg font-bold tabular-nums"
        >
          <svg aria-hidden="true" viewBox="0 0 80 80" className="absolute inset-0 h-full w-full -rotate-90" fill="none" strokeWidth="6">
            <circle cx="40" cy="40" r="36" stroke="#ffffff35" />
            {completedCount > 0 && (
              <circle cx="40" cy="40" r="36" pathLength="100" stroke="#65e7d5" strokeLinecap="round"
                strokeDasharray={`${100 * completedCount / totalCount} 100`} />
            )}
          </svg>
          {percentage}%
        </div>
        <div>
          <h2 className="text-sm font-bold">Progresso geral</h2>
          <p className="mt-1 text-[13px] text-blue-100">{completedCount} de {totalCount} tópicos concluídos</p>
        </div>
      </div>
      <div className="academy-study-point">
        <div>
          <p className="mb-1 text-xs font-semibold text-blue-200">
            {point ? (point.slide ? 'Continue de onde parou' : started ? 'Próximo tópico' : 'Para começar') : 'Treinamento concluído'}
          </p>
          <p className="text-base font-bold leading-snug">{point?.lesson.title ?? 'Todos os tópicos disponíveis estão concluídos.'}</p>
          {point && (
            <p className="mt-1 text-xs leading-5 text-blue-100">
              {point.theme.title} · {point.slide?.title ?? `${point.lesson.durationMinutes} min`}
            </p>
          )}
        </div>
        {point && (
          <button type="button" onClick={() => onOpen(point.theme.id, point.lesson.id, point.slide?.id)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-blue-900 hover:bg-blue-50">
            {point.slide ? 'Retomar' : started ? 'Continuar' : 'Começar'}
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

const quickAnswers = ACADEMY_MODULES.flatMap((theme) =>
  availableLessons(theme).flatMap((lesson) =>
    lesson.slides.flatMap((slide) => slide.quickAnswer ? [{ theme, lesson, slide }] : []),
  ),
);

const quickAnswerThemes = ACADEMY_MODULES.filter((theme) =>
  quickAnswers.some((item) => item.theme.id === theme.id),
);

const panelClass = 'divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900';
const headingClass = 'mb-3 flex items-center gap-2 text-base font-bold tracking-tight text-slate-900 dark:text-white';
const countClass = 'rounded-md bg-slate-200/70 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300';

function QuickAnswers({ onOpen }: Pick<LibraryProps, 'onOpen'>) {
  const [expanded, setExpanded] = useState<string>();
  const [selectedThemeId, setSelectedThemeId] = useState<string>('all');
  const visibleAnswers = selectedThemeId === 'all'
    ? quickAnswers
    : quickAnswers.filter((item) => item.theme.id === selectedThemeId);

  return (
    <section className="academy-quick" aria-label="Consulta rápida">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex shrink-0 items-center gap-2 text-base font-bold tracking-tight text-slate-900 dark:text-white">
          Consulta rápida <span className={countClass}>{visibleAnswers.length}</span>
        </h2>
        {quickAnswerThemes.length > 1 && (
          <div className="min-w-0 max-w-[10.5rem]">
            <label htmlFor="academy-quick-theme-filter" className="sr-only">
              Filtrar consulta rápida por tema
            </label>
            <select
              id="academy-quick-theme-filter"
              value={selectedThemeId}
              onChange={(event) => {
                setSelectedThemeId(event.target.value);
                setExpanded(undefined);
              }}
              className="min-h-8 w-full truncate rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:ring-blue-900/40"
            >
              <option value="all">Todos os temas</option>
              {quickAnswerThemes.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className={panelClass}>
        {visibleAnswers.map(({ theme, lesson, slide }) => {
          const active = expanded === slide.id;
          return (
            <div key={slide.id} className={active ? 'bg-blue-50/60 dark:bg-blue-950/40' : ''}>
              <button type="button" aria-expanded={active} aria-controls={`answer-${slide.id}`}
                onClick={() => setExpanded(active ? undefined : slide.id)}
                className="flex min-h-[3.75rem] w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold leading-5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <i aria-hidden="true" className={`bi ${theme.icon} ${theme.accentTextClass} shrink-0 text-base`} />
                <span className="flex-1">{keepCurrencyTogether(slide.title)}</span>
                <i aria-hidden="true" className={`bi ${active ? 'bi-dash' : 'bi-plus'} shrink-0 text-lg text-slate-500 dark:text-slate-300`} />
              </button>
              <div id={`answer-${slide.id}`} hidden={!active} className="px-4 pb-3 pl-11 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                <p className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {theme.title} · {lesson.title}
                </p>
                <p>{keepCurrencyTogether(slide.quickAnswer!)}</p>
                <button type="button" onClick={() => onOpen(theme.id, lesson.id, slide.id)}
                  className="mt-1 inline-flex min-h-9 items-center gap-2 font-semibold text-blue-700 hover:underline dark:text-blue-300">
                  Ver no tópico <i className="bi bi-arrow-right" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SearchResults({ search, onOpen }: Pick<LibraryProps, 'search' | 'onOpen'>) {
  const results = useMemo(() => searchCourse(ACADEMY_MODULES, search), [search]);
  const totalSections = results.reduce(
    (sum, item) => sum + item.matches.reduce((acc, match) => acc + match.indices.length, 0),
    0,
  );
  const countLabel = totalSections > 0
    ? `${totalSections} ${totalSections === 1 ? 'seção' : 'seções'}`
    : results.length > 0
      ? `${results.length} ${results.length === 1 ? 'tema' : 'temas'}`
      : '0';

  return (
    <section aria-label="Tópicos encontrados na busca">
      <h2 className={headingClass} aria-live="polite">
        Resultados para “{search.trim()}”
        <span className={countClass}>{countLabel}</span>
      </h2>
      <div className={panelClass}>
        {!results.length && (
          <p role="status" className="px-6 py-10 text-center text-sm text-slate-600 dark:text-slate-300">
            Nenhum resultado. Tente buscar por uma palavra como “frete”, “prazo” ou “avaria”.
          </p>
        )}
        {results.map(({ theme, matches }) => (
          <div key={theme.id} className="space-y-3 p-4 sm:px-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-800 dark:text-slate-100">
              <i className={`bi ${theme.icon} ${theme.accentTextClass}`} aria-hidden="true" />{theme.title}
            </h3>
            {!matches.length && (
              <button type="button" onClick={() => onOpen(theme.id)} className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">
                Abrir tema · {theme.subtitle}
              </button>
            )}
            {matches.map(({ lesson, indices }) => (
              <div key={lesson.id}>
                <h4 className="mb-1 text-sm font-semibold">{lesson.title}</h4>
                {indices.map((index) => {
                  const slide = lesson.slides[index];
                  const excerpt = findSlideExcerpt(slide, search);
                  return (
                    <button type="button" key={slide.id} onClick={() => onOpen(theme.id, lesson.id, slide.id)}
                      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                      <span className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-400">Seção {index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold text-blue-800 dark:text-blue-300">{keepCurrencyTogether(slide.title)}</span>
                        {excerpt && (
                          <span className="mt-1 block text-[13px] text-slate-600 dark:text-slate-300">
                            {keepCurrencyTogether(excerpt)}
                          </span>
                        )}
                      </span>
                      <i className="bi bi-arrow-right text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export function AcademyLibrary({ progress, unreadUpdates, search, onOpen, onReset }: LibraryProps) {
  const [showAnswers, setShowAnswers] = useState(false);
  if (search.trim()) return <SearchResults search={search} onOpen={onOpen} />;
  return (
    <div className="space-y-5">
      <StudyOverview progress={progress} onOpen={onOpen} />
      <div role="group" aria-label="Modo de consulta" className="academy-library-switch grid grid-cols-2 rounded-xl bg-slate-200/80 p-1 dark:bg-slate-800">
        {['Temas', 'Consulta rápida'].map((label, index) => (
          <button type="button" key={label} aria-pressed={showAnswers === (index === 1)}
            onClick={() => setShowAnswers(index === 1)}
            className="min-h-10 rounded-lg px-1 text-[13px] font-semibold aria-pressed:bg-white aria-pressed:text-blue-800 aria-pressed:shadow-sm dark:aria-pressed:bg-slate-950 dark:aria-pressed:text-blue-300">
            {label}
          </button>
        ))}
      </div>
      <div className="academy-library-panels" data-answers={showAnswers}>
        <section className="academy-themes" aria-label="Temas de treinamento">
          <h2 className={headingClass}>Temas de treinamento <span className={countClass}>{ACADEMY_MODULES.length}</span></h2>
          <div className={panelClass}>
            {ACADEMY_MODULES.map((mod) => (
              <AcademyModuleRow key={mod.id} module={mod}
                progress={getModuleProgress(mod, progress.completedLessonIds)}
                unreadRuleCount={unreadUpdates.filter((update) => update.moduleId === mod.id).length}
                onSelect={() => onOpen(mod.id)} />
            ))}
          </div>
        </section>
        <QuickAnswers onOpen={onOpen} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <p>Seu progresso fica salvo neste navegador.</p>
        {(progress.lastViewed || progress.completedLessonIds.length > 0 || progress.checkedChecklistIds.length > 0 || progress.readRuleUpdateIds.length > 0) && (
          <button type="button" onClick={onReset} className="py-2 font-semibold hover:text-rose-600">Reiniciar progresso</button>
        )}
      </div>
    </div>
  );
}
