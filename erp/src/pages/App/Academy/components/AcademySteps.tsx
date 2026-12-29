import React from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyStep } from '../types';

export function AcademySteps({ steps }: { steps: readonly AcademyStep[] }) {
  return (
    <ol className="space-y-4">
      {steps.map((step, idx) => (
        <li key={step.label} className="flex gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200" aria-hidden="true">
            {idx + 1}
          </span>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">{keepCurrencyTogether(step.label)}</p>
            <p className="mt-1 max-w-[67ch]">{keepCurrencyTogether(step.detail)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
