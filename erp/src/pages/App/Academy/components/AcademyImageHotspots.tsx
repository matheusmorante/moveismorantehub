import React, { useId, useState } from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyHotspotGuide } from '../types';
import { imageRegionStyle } from './academyImageRegion';

export function AcademyImageHotspots({ guide }: { guide: AcademyHotspotGuide }) {
  const { title, image, points } = guide;
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const selected = active === null ? undefined : points[active];
  const togglePoint = (index: number) => setActive((current) => (current === index ? null : index));

  return (
    <figure aria-labelledby={id} className="max-w-[44rem] rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950 sm:p-4">
      <figcaption id={id} className="font-bold text-slate-900 dark:text-white">{keepCurrencyTogether(title)}</figcaption>
      <p className="mt-1 text-sm">Selecione um ponto na imagem ou um item da lista para destacar o campo.</p>
      <div className="relative my-3 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700">
        <img src={image.src} alt={image.alt} width={image.width} height={image.height}
          className="block h-auto w-full" loading="lazy" draggable={false} />
        {selected && (
          <span aria-hidden="true" className="pointer-events-none absolute rounded-md border-2 border-orange-600 bg-orange-100/25"
            style={imageRegionStyle(image, selected.highlight)} />
        )}
        {points.map(({ label, highlight, marker }, index) => {
          const x = 100 * (marker?.x ?? highlight.x + highlight.width / 2) / image.width;
          const y = 100 * (marker?.y ?? highlight.y + highlight.height / 2) / image.height;
          return (
            <button type="button" key={label}
              aria-label={`Localizar ${label} na imagem`}
              aria-pressed={active === index} aria-controls={`${id}-point-${index}`}
              className="absolute z-10 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-blue-700 text-sm font-bold text-white shadow-md hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 aria-pressed:bg-orange-700"
              style={{ left: `clamp(1.25rem, ${x}%, calc(100% - 1.25rem))`, top: `clamp(1.25rem, ${y}%, calc(100% - 1.25rem))` }}
              onClick={() => togglePoint(index)}>
              {index + 1}
            </button>
          );
        })}
      </div>
      <ol className="divide-y divide-slate-200 dark:divide-slate-700">
        {points.map(({ label, detail }, index) => {
          const isActive = active === index;
          return (
            <li key={label} id={`${id}-point-${index}`} data-active={isActive}
              className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2 rounded-md px-2 py-2.5 text-sm data-[active=true]:bg-blue-100 dark:data-[active=true]:bg-blue-950">
              <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full font-semibold ${
                isActive
                  ? 'bg-orange-700 text-white'
                  : 'bg-blue-50 text-blue-800 dark:bg-slate-800 dark:text-blue-200'
              }`}>{index + 1}</span>
              <div>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => togglePoint(index)}
                  className="text-left font-bold text-slate-900 hover:text-blue-700 hover:underline dark:text-slate-100 dark:hover:text-blue-300"
                >
                  {keepCurrencyTogether(label)}
                </button>
                <p className="mt-0.5">{keepCurrencyTogether(detail)}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
