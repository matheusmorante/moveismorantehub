import React, { useId, useRef, useState } from 'react';
import type { AcademyWalkthrough } from '../types';
import { imageRegionStyle } from './academyImageRegion';
import { AcademySteps } from './AcademySteps';

const control = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-blue-700 hover:bg-blue-50 aria-disabled:cursor-default aria-disabled:opacity-40 dark:border-slate-600 dark:text-blue-300 dark:hover:bg-slate-800';

export function AcademyImageWalkthrough({ walkthrough }: { walkthrough: AcademyWalkthrough }) {
  const { title, steps } = walkthrough;
  const heading = useId();
  const [index, setIndex] = useState(0);
  const [listView, setListView] = useState(false);
  const touch = useRef<React.Touch | null>(null);
  const step = steps[index];
  if (!step) return null;
  const { image, highlight } = step;
  const move = (delta: number) => setIndex((current) => Math.max(0, Math.min(current + delta, steps.length - 1)));

  return (
    <div role="group" aria-labelledby={heading} aria-roledescription={listView ? undefined : 'carrossel'}
      className="max-w-[44rem] rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950 sm:p-4"
      onKeyDown={(event) => {
        if (listView || event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          move(event.key === 'ArrowRight' ? 1 : -1);
        }
      }}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h4 id={heading} className="font-bold leading-snug text-slate-900 dark:text-white">{title}</h4>
        {steps.length > 1 && (
          <button type="button" onClick={() => setListView((current) => !current)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">
            <i className={listView ? 'bi bi-images' : 'bi bi-list-ol'} aria-hidden="true" />
            {listView ? 'Voltar às imagens' : 'Ler todos os passos'}
          </button>
        )}
      </div>
      {!listView && steps.length > 1 && (
        <div className="my-3 flex items-center justify-between gap-2">
          <button type="button" aria-label="Passo anterior" aria-disabled={index === 0}
            className={control} onClick={() => move(-1)}>
            <i className="bi bi-arrow-left" aria-hidden="true" />
          </button>
          <span className="text-sm font-semibold tabular-nums">Passo {index + 1} de {steps.length}</span>
          <button type="button" aria-label="Próximo passo" aria-disabled={index === steps.length - 1}
            className={control} onClick={() => move(1)}>
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </button>
        </div>
      )}
      {listView ? (
        <div className="mt-3 text-sm leading-relaxed"><AcademySteps steps={steps} /></div>
      ) : <figure aria-live="polite" aria-atomic="true">
        <div className="mx-auto grid w-full place-items-center rounded-lg bg-white"
          style={{ aspectRatio: image.width / image.height, maxWidth: image.width, touchAction: 'pan-y pinch-zoom' }}
          onTouchStart={({ touches }) => { touch.current = touches.length === 1 ? touches[0] : null; }}
          onTouchCancel={() => { touch.current = null; }}
          onTouchEnd={({ changedTouches }) => {
            const start = touch.current;
            touch.current = null;
            if (!start) return;
            const dx = changedTouches[0].clientX - start.clientX;
            const dy = changedTouches[0].clientY - start.clientY;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
          }}>
          <div className="relative w-full">
            <img src={image.src} alt={image.alt} width={image.width} height={image.height}
              className="block h-auto w-full rounded-lg" loading="lazy" draggable={false} />
            <span aria-hidden="true" className="pointer-events-none absolute rounded-md ring-[3px] ring-orange-600 ring-offset-1 ring-offset-white"
              style={imageRegionStyle(image, highlight)} />
          </div>
        </div>
        <figcaption className="mt-3">
          <span className="sr-only">Passo {index + 1} de {steps.length}. </span>
          <strong className="block text-slate-900 dark:text-white">{step.label}</strong>
          <p className="mt-1 text-sm leading-relaxed">{step.detail}</p>
        </figcaption>
      </figure>}
    </div>
  );
}
