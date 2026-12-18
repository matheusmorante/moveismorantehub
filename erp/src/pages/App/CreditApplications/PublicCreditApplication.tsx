import { useState } from 'react';
import { CreditApplicationForm } from './CreditApplicationForm';

export default function PublicCreditApplication() {
  const [submitted, setSubmitted] = useState(false);
  return <main className="min-h-[100dvh] bg-slate-100 dark:bg-slate-950 sm:flex sm:items-center sm:justify-center sm:p-6">
    {submitted ? <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-white p-8 text-center dark:bg-slate-900 sm:min-h-0 sm:max-w-md sm:rounded-3xl sm:py-16 sm:shadow-xl">
      <i className="bi bi-check-circle-fill text-5xl text-emerald-500" aria-hidden="true" />
      <h1 className="mt-5 text-2xl font-black text-slate-800 dark:text-white">Ficha enviada</h1>
      <p className="mt-2 text-slate-500">Recebemos seus dados. Obrigado pelo preenchimento.</p>
    </div> : <div className="h-[100dvh] w-full sm:flex sm:h-[92vh] sm:max-w-3xl sm:justify-center">
      <CreditApplicationForm publicForm onSaved={() => setSubmitted(true)} />
    </div>}
  </main>;
}
