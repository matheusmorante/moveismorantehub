import React, { useRef } from 'react';
import type { AcademyLesson } from '../types';
import { AcademySlideBody } from './AcademySlideBody';

interface AcademyLessonPlayerProps {
  lesson: AcademyLesson;
  moduleTitle: string;
  slideIndex: number;
  onSelectSlide: (id: string) => void;
  isCompleted: boolean;
  hasNextLesson: boolean;
  onToggleComplete: () => void;
  onCompleteAndNext: () => void;
}

export function AcademyLessonPlayer({
  lesson, moduleTitle, slideIndex, onSelectSlide, isCompleted, hasNextLesson,
  onToggleComplete, onCompleteAndNext,
}: AcademyLessonPlayerProps) {
  const article = useRef<HTMLElement>(null);
  const contents = useRef<HTMLDetailsElement>(null);
  const slide = lesson.slides[slideIndex];
  const total = lesson.slides.length;

  function selectSlide(index: number) {
    const target = lesson.slides[index];
    if (!target) return;
    if (contents.current) contents.current.open = false;
    if (index !== slideIndex) onSelectSlide(target.id);
    window.requestAnimationFrame(() => {
      const el = article.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (el.getBoundingClientRect().top < 0) el.scrollIntoView?.({ block: 'start' });
    });
  }

  if (!slide) return null;
  const nextSlide = lesson.slides[slideIndex + 1];
  return (
    <div className="academy-player min-w-0 space-y-4">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-blue-700 dark:text-blue-300">{moduleTitle}</span>
            {lesson.topic && <><i aria-hidden="true" className="bi bi-chevron-right text-[10px]" />{lesson.topic}</>}
            {!lesson.inPreparation && <><span>·</span><span>{lesson.durationMinutes} min</span></>}
          </p>
          {!lesson.inPreparation && (
            <button type="button" onClick={onToggleComplete} aria-pressed={isCompleted}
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
        <h2 className="text-[1.4rem] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-2xl">{lesson.title}</h2>
        <p className="max-w-[75ch] text-sm leading-relaxed text-slate-600 dark:text-slate-300">{lesson.summary}</p>
      </header>

      <article ref={article} tabIndex={-1} aria-labelledby="academy-slide-heading"
        className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        {total > 1 && (
          <details ref={contents} className="academy-accordion border-b border-slate-200 dark:border-slate-700">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-t-2xl bg-slate-50 px-4 py-2.5 text-[13px] font-semibold hover:bg-blue-50 dark:bg-slate-800/60 dark:hover:bg-slate-800 sm:px-6">
              <span className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
                <i aria-hidden="true" className="bi bi-list-ol text-base" />
                Índice dos slides
                <i aria-hidden="true" className="academy-chevron bi bi-chevron-down text-xs" />
              </span>
              <span className="tabular-nums text-slate-600 dark:text-slate-300">
                Slide {slideIndex + 1} de {total}
              </span>
            </summary>
            <ol className="space-y-1 p-2" aria-label="Slides do tópico">
              {lesson.slides.map((item, index) => (
                <li key={item.id}>
                  <button type="button" onClick={() => selectSlide(index)}
                    aria-current={index === slideIndex ? 'step' : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                      index === slideIndex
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
        <p aria-live="polite" className="sr-only">Slide {slideIndex + 1} de {total}. {slide.title}</p>
        <AcademySlideBody slide={slide} />
        {!lesson.inPreparation && (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-700 sm:px-6">
            {slideIndex > 0 && (
              <button type="button" onClick={() => selectSlide(slideIndex - 1)} aria-label="Slide anterior"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
                <i className="bi bi-arrow-left" aria-hidden="true" />Anterior
              </button>
            )}
            {nextSlide ? (
              <button type="button" onClick={() => selectSlide(slideIndex + 1)}
                title={nextSlide.title}
                className="academy-next-slide ml-auto inline-flex min-h-11 items-center justify-end gap-3 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                <span className="text-left">
                  <span className="academy-next-label block">{nextSlide.example ? 'Ver exemplo' : 'Próximo slide'}</span>
                  <span className="academy-next-title block">{nextSlide.title}</span>
                </span>
                <i className="bi bi-arrow-right" aria-hidden="true" />
              </button>
            ) : (
              <button type="button" onClick={onCompleteAndNext}
                className="ml-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
                {hasNextLesson ? isCompleted ? 'Próximo tópico' : 'Concluir e avançar'
                  : isCompleted ? 'Voltar aos temas' : 'Concluir tópico'}
                <i className="bi bi-arrow-right" aria-hidden="true" />
              </button>
            )}
          </footer>
        )}
      </article>
    </div>
  );
}

export default AcademyLessonPlayer;
