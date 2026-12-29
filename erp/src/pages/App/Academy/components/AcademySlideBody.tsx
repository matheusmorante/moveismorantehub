import React from 'react';
import { Link } from 'react-router-dom';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyCalloutTone, AcademySlide } from '../types';
import { AcademyDocumentPreviewView } from './AcademyDocumentPreview';
import { AcademyExample } from './AcademyExample';
import { AcademyFlowDiagramView } from './AcademyFlowDiagramView';
import { AcademyImageHotspots } from './AcademyImageHotspots';
import { AcademyCards, AcademyImpactView, AcademySwimlaneView, AcademyTimelineView } from './AcademyLessonFigures';
import { AcademyRelationshipGraphView } from './AcademyRelationshipGraphView';
import { AcademyBarChart } from './AcademyVisuals';
import { AcademyImageWalkthrough } from './AcademyImageWalkthrough';
import { AcademySteps } from './AcademySteps';

const CALLOUT_STYLES: Record<AcademyCalloutTone, { box: string; icon: string; label: string }> = {
  info: {
    box: 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100',
    icon: 'bi-info-circle-fill text-blue-600 dark:text-blue-400',
    label: 'Informação',
  },
  warning: {
    box: 'border-amber-400 bg-amber-100 text-[#3b1900] dark:border-amber-500/60 dark:bg-amber-950/40 dark:text-amber-100',
    icon: 'bi-exclamation-triangle-fill text-amber-700 dark:text-amber-400',
    label: 'Atenção',
  },
  danger: {
    box: 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-100',
    icon: 'bi-shield-exclamation text-rose-600 dark:text-rose-400',
    label: 'Regra crítica',
  },
  success: {
    box: 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100',
    icon: 'bi-check-circle-fill text-emerald-600 dark:text-emerald-400',
    label: 'Boa prática',
  },
  script: {
    box: 'border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-100',
    icon: 'bi-chat-quote-fill text-indigo-600 dark:text-indigo-400',
    label: 'O que falar',
  },
};

const linkClass = 'inline-flex items-center gap-2 py-1 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300';

export function AcademySlideBody({ slide }: { slide: AcademySlide }) {
  const headingId = `academy-section-${slide.id}`;
  return (
    <section data-academy-section={slide.id} tabIndex={-1} aria-labelledby={headingId}
      className="academy-slide-body scroll-mt-4 space-y-5 text-[15px] leading-6 text-slate-700 dark:text-slate-200">
      <div>
        {slide.badge && <p className="mb-1.5 text-[13px] font-bold text-blue-700 dark:text-blue-300">{slide.badge}</p>}
        <h3 id={headingId} className="text-xl font-bold leading-snug tracking-tight text-slate-900 dark:text-white sm:text-[22px]">
          {keepCurrencyTogether(slide.title)}
        </h3>
        {slide.subtitle && <p className="mt-2 max-w-[70ch]">{keepCurrencyTogether(slide.subtitle)}</p>}
      </div>

      {slide.example && <AcademyExample example={slide.example} />}
      {slide.documentPreview && <AcademyDocumentPreviewView document={slide.documentPreview} />}
      {slide.flow && <AcademyFlowDiagramView diagram={slide.flow} />}
      {slide.chart && <AcademyBarChart chart={slide.chart} />}

      {slide.paragraphs?.map((item) => <p key={item} className="max-w-[70ch]">{keepCurrencyTogether(item)}</p>)}
      {slide.graph && <AcademyRelationshipGraphView graph={slide.graph} />}
      {slide.timeline && <AcademyTimelineView timeline={slide.timeline} />}
      {slide.swimlane && <AcademySwimlaneView swimlane={slide.swimlane} />}
      {slide.impact && <AcademyImpactView impact={slide.impact} />}
      {slide.table && (
        <table aria-labelledby={headingId} data-compact={slide.table.compact}
          className="academy-reference w-full max-w-[44rem] table-fixed border-collapse text-left text-sm leading-relaxed data-[compact=true]:max-w-[28rem]">
          <thead className="border-y border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100">
            <tr>
              <th scope="col" className="w-[37%] px-3 py-2 font-semibold">{slide.table.columns[0]}</th>
              <th scope="col" className="px-3 py-2 font-semibold">{slide.table.columns[1]}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 border-b border-slate-200 dark:divide-slate-700 dark:border-slate-700">
            {slide.table.rows.map(([label, detail]) => (
              <tr key={label} className="align-top">
                <th scope="row" className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{keepCurrencyTogether(label)}</th>
                <td className="px-3 py-2.5">{keepCurrencyTogether(detail)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {slide.cards && <AcademyCards cards={slide.cards} />}
      {slide.bullets && (
        <ul className="max-w-[70ch] list-disc space-y-2.5 pl-5 marker:text-blue-600 dark:marker:text-blue-300">
          {slide.bullets.map((bullet) => <li key={bullet} className="pl-1">{keepCurrencyTogether(bullet)}</li>)}
        </ul>
      )}
      {slide.steps && <AcademySteps steps={slide.steps} />}

      {slide.walkthrough && <AcademyImageWalkthrough walkthrough={slide.walkthrough} />}
      {slide.hotspots && <AcademyImageHotspots guide={slide.hotspots} />}

      {slide.checklist && (
        <ul aria-label="Itens para conferir" className="divide-y divide-slate-200 rounded-xl border border-slate-200 px-4 dark:divide-slate-700 dark:border-slate-700">
          {slide.checklist.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-3">
              <i aria-hidden="true" className="bi bi-check2 shrink-0 text-lg text-teal-700 dark:text-teal-300" />
              {keepCurrencyTogether(item.label)}
            </li>
          ))}
        </ul>
      )}

      {slide.callouts?.map((callout) => {
        const style = CALLOUT_STYLES[callout.tone];
        const Text = callout.tone === 'script' ? 'blockquote' : 'p';
        return (
          <aside key={callout.title} aria-label={style.label}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${style.box}`}>
            <i className={`bi ${style.icon} text-base`} aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">{keepCurrencyTogether(callout.title)}</p>
              <Text className="mt-1 max-w-[65ch] text-[15px] leading-6">{keepCurrencyTogether(callout.text)}</Text>
            </div>
          </aside>
        );
      })}
      {slide.link && (slide.link.external ? (
        <a href={slide.link.to} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {slide.link.label}<i className="bi bi-box-arrow-up-right" aria-hidden="true" />
        </a>
      ) : (
        <Link to={slide.link.to} className={linkClass}>
          {slide.link.label}<i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      ))}
    </section>
  );
}
