import React from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyExampleCards, AcademyImpactComparison, AcademySwimlane, AcademyTimeline } from '../types';
import './academyDiagrams.css';

export function AcademyTimelineView({ timeline }: { timeline: AcademyTimeline }) {
  return (
    <figure aria-label={timeline.title} className="academy-diagram">
      <figcaption className="academy-diagram-heading">{keepCurrencyTogether(timeline.title)}</figcaption>
      <ol className="ml-2 space-y-4 border-l-2 border-slate-300 pl-5 dark:border-slate-600">
        {timeline.steps.map(({ label, detail }) => (
          <li key={label} className="relative before:absolute before:-left-[1.65rem] before:top-1 before:size-3 before:rounded-full before:border-2 before:border-blue-700 before:bg-white dark:before:border-blue-300 dark:before:bg-slate-900">
            <strong>{keepCurrencyTogether(label)}</strong>
            <p>{keepCurrencyTogether(detail)}</p>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function AcademySwimlaneView({ swimlane }: { swimlane: AcademySwimlane }) {
  return (
    <figure aria-label={swimlane.title} className="academy-diagram">
      <figcaption className="academy-diagram-heading">{keepCurrencyTogether(swimlane.title)}</figcaption>
      <ol className="space-y-1.5">
        {swimlane.lanes.map(({ label, detail, handoff }) => (
          <li key={label} className="academy-lane grid overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
            <strong className="bg-slate-100 px-3 py-2 text-blue-900 dark:bg-slate-800 dark:text-blue-200">{keepCurrencyTogether(label)}</strong>
            <div className="bg-white px-3 py-2 dark:bg-slate-900">
              <p>{keepCurrencyTogether(detail)}</p>
              {handoff && (
                <p className="mt-1 flex items-start gap-1.5 font-semibold text-blue-800 dark:text-blue-200">
                  <span aria-hidden="true">↓</span>{keepCurrencyTogether(handoff)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function AcademyImpactView({ impact }: { impact: AcademyImpactComparison }) {
  return (
    <figure aria-label={impact.title} className="academy-diagram">
      <figcaption className="academy-diagram-heading">{keepCurrencyTogether(impact.title)}</figcaption>
      <div className="academy-figure-columns grid gap-3">
        {impact.scenarios.map(({ label, events }) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
            <strong>{keepCurrencyTogether(label)}</strong>
            <ol className="mt-2">
              {events.map((event, index) => (
                <li key={event} className="pl-4">
                  {index > 0 && <span aria-hidden="true" className="block text-blue-700 dark:text-blue-300">↓</span>}
                  {keepCurrencyTogether(event)}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </figure>
  );
}

export function AcademyCards({ cards }: { cards: AcademyExampleCards }) {
  return (
    <figure aria-label={cards.title}>
      <figcaption className="mb-2 font-bold text-slate-900 dark:text-white">{keepCurrencyTogether(cards.title)}</figcaption>
      <ul className="academy-figure-columns grid gap-3">
        {cards.items.map(({ label, detail }) => (
          <li key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-800/60">
            <strong className="block text-slate-900 dark:text-slate-100">{keepCurrencyTogether(label)}</strong>
            <p className="mt-1 leading-relaxed">{keepCurrencyTogether(detail)}</p>
          </li>
        ))}
      </ul>
    </figure>
  );
}
