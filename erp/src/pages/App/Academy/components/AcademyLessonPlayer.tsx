import React, { useRef } from 'react';
import type { AcademyLesson } from '../types';
import { AcademySlideBody } from './AcademySlideBody';

interface AcademyLessonPlayerProps {
  lesson: AcademyLesson;
  moduleTitle: string;
  currentSectionId?: string;
  onSelectSection: (id: string) => void;
  isCompleted: boolean;
  hasNextLesson: boolean;
  onToggleComplete: () => void;
  onNext: () => void;
  onCompleteAndNext: () => void;
}

export function AcademyLessonPlayer({
  lesson, moduleTitle, currentSectionId, onSelectSection, isCompleted, hasNextLesson,
  onToggleComplete, onNext, onCompleteAndNext,
}: AcademyLessonPlayerProps) {
  const contents = useRef<HTMLDetailsElement>(null);
  const headingId = `academy-topic-${lesson.id}`;
  return (
    <article data-academy-topic={lesson.id} tabIndex={-1} aria-labelledby={headingId}
      className="academy-player min-w-0 scroll-mt-5 space-y-4">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-blue-700 dark:text-blue-300">{moduleTitle}</span>
            {lesson.topic && <><i aria-hidden="true" className="bi bi-chevron-right text-[10px]" />{lesson.topic}</>}
            {!lesson.inPreparation && <><span>·</span><span>{lesson.durationMinutes} min</span></>}
          </p>
          {!lesson.inPreparation && (
            <button type="button" onClick={onToggleComplete} aria-pressed={isCompleted} aria-describedby={headingId}
              title={isCompleted ? 'Reabrir tópico' : 'Marcar tópico como concluído'}
              className={`academy-mark-complete inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-[13px] font-semibold ${
                isCompleted ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}>
              <i className={`bi ${isCompleted ? 'bi-check-circle-fill' : 'bi-check-circle'}`} aria-hidden="true" />
              <span className="academy-mark-label">{isCompleted ? 'Concluído' : 'Marcar concluído'}</span>
            </button>
          )}
        </div>
        <h2 id={headingId} className="text-[1.4rem] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-2xl">{lesson.title}</h2>
        <p className="max-w-[75ch] text-sm leading-relaxed text-slate-600 dark:text-slate-300">{lesson.summary}</p>
      </header>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        {lesson.slides.length > 1 && (
          <details ref={contents} className="academy-accordion border-b border-slate-200 dark:border-slate-700">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-t-2xl bg-slate-50 px-4 py-2.5 text-[13px] font-semibold hover:bg-blue-50 dark:bg-slate-800/60 dark:hover:bg-slate-800 sm:px-6">
              <span className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
                <i aria-hidden="true" className="bi bi-list-ol text-base" />
                Neste tópico
                <i aria-hidden="true" className="academy-chevron bi bi-chevron-down text-xs" />
              </span>
              <span className="tabular-nums text-slate-600 dark:text-slate-300">
                {lesson.slides.length} seções
              </span>
            </summary>
            <ol className="space-y-1 p-2" aria-label="Seções do tópico">
              {lesson.slides.map((item, index) => (
                <li key={item.id}>
                  <button type="button" onClick={() => {
                    if (contents.current) contents.current.open = false;
                    onSelectSection(item.id);
                  }}
                    aria-current={item.id === currentSectionId ? 'location' : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                      item.id === currentSectionId
                        ? 'bg-blue-50 font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}>
                    <span className="text-xs font-semibold tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                    <span>{item.title}</span>
                    {item.example && <span className="ml-auto rounded bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200">Exemplo</span>}
                  </button>
                </li>
              ))}
            </ol>
          </details>
        )}
        <div className="divide-y divide-slate-200 dark:divide-slate-700">
          {lesson.slides.map((section) => <AcademySlideBody key={section.id} slide={section} />)}
        </div>
        {!lesson.inPreparation && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-700 sm:px-6">
            {!isCompleted && (
              <button type="button" onClick={onCompleteAndNext} aria-describedby={headingId}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950">
                <i className="bi bi-check-circle" aria-hidden="true" />
                {hasNextLesson ? 'Concluir e avançar' : 'Concluir tópico'}
              </button>
            )}
            <button type="button" onClick={onNext} aria-describedby={headingId}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
              {hasNextLesson ? 'Próximo tópico' : 'Voltar aos temas'}
              <i className={hasNextLesson ? 'bi bi-arrow-right' : 'bi bi-grid'} aria-hidden="true" />
            </button>
          </footer>
        )}
      </div>
    </article>
  );
}

export default AcademyLessonPlayer;
