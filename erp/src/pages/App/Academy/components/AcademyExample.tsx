import React from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademySlide } from '../types';

export function AcademyExample({ example }: { example: NonNullable<AcademySlide['example']> }) {
  return (
    <section aria-label="Exemplo resolvido" className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      <dl className="divide-y divide-slate-200 dark:divide-slate-700">
        {example.fields.map(({ label, detail }) => (
          <div key={label} className="academy-example-row grid gap-1 px-4 py-3">
            <dt className="text-sm font-bold text-slate-900 dark:text-slate-100">{label}</dt>
            <dd className="text-sm leading-relaxed">{keepCurrencyTogether(detail)}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-start gap-3 border-t border-emerald-200 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
        <i className="bi bi-check-circle-fill mt-0.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <p><strong className="block">Resultado</strong>{keepCurrencyTogether(example.result)}</p>
      </div>
    </section>
  );
}
