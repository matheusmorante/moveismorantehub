import { financialMonthLabel } from '../../../../../../shared-utils/financialMonths';

interface Props {
  selected: string;
  previous: string | null;
  next: string | null;
  loading: boolean;
  error: boolean;
  onChange: (month: string) => void;
  onRetry: () => void;
}

export function TransactionMonthSelector({ selected, previous, next, loading, error, onChange, onRetry }: Props) {
  const disabled = loading || error;
  const monthLabel = (month: string) => {
    const [name, year] = financialMonthLabel(month).split(' ');
    return <span className="flex flex-col items-center justify-center leading-tight sm:flex-row"><span>{name}</span><span className="sm:ml-1">{year}</span></span>;
  };

  return (
    <div className="w-full">
      <nav aria-label="Filtrar movimentações por mês" className="flex w-full items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
        <button type="button" aria-label="Mês anterior" disabled={!previous || disabled} onClick={() => previous && onChange(previous)} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800">
          <i className="bi bi-chevron-left" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          {previous && <button type="button" disabled={disabled} aria-label={financialMonthLabel(previous)} onClick={() => onChange(previous)} className="w-full rounded-lg px-1 py-2 text-[10px] font-medium lowercase text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800 sm:text-xs">{monthLabel(previous)}</button>}
        </div>
        <span aria-current="date" aria-label={financialMonthLabel(selected)} className="min-w-0 flex-1 rounded-lg bg-slate-100 px-1 py-2 text-center text-xs font-bold lowercase text-slate-900 dark:bg-slate-800 dark:text-white">{monthLabel(selected)}</span>
        <div className="min-w-0 flex-1 text-center">
          {next && <button type="button" disabled={disabled} aria-label={financialMonthLabel(next)} onClick={() => onChange(next)} className="w-full rounded-lg px-1 py-2 text-[10px] font-medium lowercase text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800 sm:text-xs">{monthLabel(next)}</button>}
        </div>
        <button type="button" aria-label="Próximo mês" disabled={!next || disabled} onClick={() => next && onChange(next)} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800">
          <i className="bi bi-chevron-right" aria-hidden="true" />
        </button>
      </nav>
      {error && <p role="alert" className="mt-1 text-xs text-rose-700">Não foi possível carregar os meses. <button type="button" onClick={onRetry} className="font-bold underline">Tentar novamente</button></p>}
    </div>
  );
}
