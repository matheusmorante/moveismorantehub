import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { ERPListPagination } from '@/components/shared/ERPListPagination';
import ConfirmModal from '@/components/shared/ConfirmModal';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { getProfileRoles } from '@/pages/utils/auth/accessRoles';
import { canPerform } from '@/pages/utils/auth/permissionService';
import { CreditApplicationForm } from './CreditApplicationForm';
import { CREDIT_PAGE_SIZE, deleteCreditApplication, listCreditApplications, readCreditApplication } from './creditApplicationService';
import type { CreditApplicationRecord, CreditApplicationSummary } from './creditApplicationModel';

type Dialog = { mode: 'new' } | { mode: 'view' | 'edit'; id: string };
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

export default function CreditApplicationsPage() {
  const { profile } = useAuth();
  const roles = profile ? getProfileRoles(profile) : [];
  const canEdit = canPerform('createEditOrders', roles);
  const canDelete = canPerform('deleteOrders', roles);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [rows, setRows] = useState<CreditApplicationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [record, setRecord] = useState<CreditApplicationRecord | null>(null);
  const [recordError, setRecordError] = useState(false);
  const [toDelete, setToDelete] = useState<CreditApplicationSummary | null>(null);
  const [copyFallback, setCopyFallback] = useState('');
  useBodyScrollLock(!!dialog);
  const activeRecord = dialog && dialog.mode !== 'new' && record?.id === dialog.id ? record : null;

  useEffect(() => {
    const timer = window.setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setLoadError(false);
    listCreditApplications(query, page, controller.signal).then((result) => {
      if (!controller.signal.aborted) { setRows(result.rows); setTotal(result.total); }
    }).catch(() => { if (!controller.signal.aborted) setLoadError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, page, reload, profile?.id]);

  useEffect(() => {
    let cancelled = false;
    setRecord(null); setRecordError(false);
    if (dialog && dialog.mode !== 'new') {
      readCreditApplication(dialog.id).then((data) => { if (!cancelled) setRecord(data); })
        .catch(() => { if (!cancelled) setRecordError(true); });
    }
    return () => { cancelled = true; };
  }, [dialog]);

  async function copyLink() {
    const link = `${window.location.origin}/ficha-crediario`;
    try {
      await navigator.clipboard.writeText(link); setCopyFallback('');
      if (['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)) {
        toast.info('Link local copiado. Ele só funciona neste computador.');
      } else toast.success('Link copiado.');
    }
    catch { setCopyFallback(link); }
  }

  async function remove(item: CreditApplicationSummary) {
    try {
      await deleteCreditApplication(item.id);
      toast.success('Ficha excluída.');
      if (rows.length === 1 && page > 1) setPage(page - 1); else setReload((value) => value + 1);
    } catch { toast.error('Não foi possível excluir a ficha. Tente novamente.'); }
  }

  const openAction = (event: React.MouseEvent<HTMLButtonElement>, action: () => void) => {
    event.currentTarget.closest('details')?.removeAttribute('open'); action();
  };

  return <section className="mx-auto w-full max-w-[1600px] space-y-6 pb-8">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">Vendas</p>
        <h1 className="mt-1 text-2xl font-black text-slate-800 dark:text-white">Fichas de crediário</h1>
        <p className="mt-1 text-sm text-slate-500">Consulte os formulários preenchidos pelos clientes.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canEdit && <button type="button" onClick={() => setDialog({ mode: 'new' })} className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700"><i className="bi bi-plus-lg mr-2" />Nova ficha</button>}
        <details className="relative">
          <summary aria-label="Opções das fichas de crediário" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 [&::-webkit-details-marker]:hidden"><i className="bi bi-three-dots-vertical" aria-hidden="true" /></summary>
          <div className="absolute right-0 z-30 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <button type="button" onClick={(event) => openAction(event, () => { void copyLink(); })} className="w-full rounded-lg px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"><i className="bi bi-link-45deg mr-2" />Copiar link do formulário</button>
          </div>
        </details>
      </div>
    </header>
    {copyFallback && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900"><label htmlFor="credit-link">Copie o link do formulário:</label><input id="credit-link" readOnly value={copyFallback} onFocus={(event) => event.currentTarget.select()} className="mt-2 w-full rounded-lg border border-blue-200 bg-white p-2 text-blue-900" /></div>}
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-100 p-4 dark:border-slate-800"><label className="sr-only" htmlFor="credit-search">Buscar pelo nome ou telefone</label>
        <div className="flex gap-2"><div className="relative min-w-0 flex-1"><i className="bi bi-search absolute left-4 top-3.5 text-slate-400" aria-hidden="true" /><input id="credit-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar pelo nome ou telefone" className="w-full rounded-xl bg-slate-50 py-3 pl-11 pr-4 text-sm outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:text-white" /></div>
          <button type="button" aria-label="Atualizar fichas" title="Atualizar fichas" disabled={loading} onClick={() => setReload((value) => value + 1)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><i className="bi bi-arrow-clockwise" aria-hidden="true" /></button>
        </div>
      </div>
      {loading ? <p className="p-8 text-center text-sm text-slate-500" role="status">Carregando fichas...</p> : loadError ? <div className="p-8 text-center text-sm text-red-600" role="alert">Não foi possível carregar as fichas. <button type="button" className="underline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</button></div> : rows.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Nenhuma ficha encontrada.</p> : <div className="space-y-3 p-3">
        {rows.map((item) => <article key={item.id} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <button type="button" onClick={() => setDialog({ mode: 'view', id: item.id })} className="min-w-0 flex-1 text-left">
            <span className="block break-words font-bold text-slate-800 dark:text-white">{item.full_name}</span>
            <span className="mt-1 block text-sm text-slate-500">Enviada em {dateFormatter.format(new Date(item.created_at))}</span>
            {(item.phone_1 || item.phone_2) && <span className="mt-1 block break-words text-sm text-slate-500">{[item.phone_1, item.phone_2].filter(Boolean).join(' · ')}</span>}
          </button>
          <details className="relative shrink-0">
            <summary aria-label={`Ações da ficha de ${item.full_name}`} className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 [&::-webkit-details-marker]:hidden"><i className="bi bi-three-dots-vertical" aria-hidden="true" /></summary>
            <div className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <button type="button" onClick={(event) => openAction(event, () => setDialog({ mode: 'view', id: item.id }))} className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">Ver ficha</button>
              {canEdit && <button type="button" onClick={(event) => openAction(event, () => setDialog({ mode: 'edit', id: item.id }))} className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">Editar</button>}
              {canDelete && <button type="button" onClick={(event) => openAction(event, () => setToDelete(item))} className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20">Excluir</button>}
            </div>
          </details>
        </article>)}
      </div>}
      <ERPListPagination ariaLabel="Paginação das fichas de crediário" page={page} pageSize={CREDIT_PAGE_SIZE} fixedPageSize={CREDIT_PAGE_SIZE} totalItems={total} onPageChange={setPage} itemLabel="fichas" loading={loading} className="px-4 py-3" />
    </div>
    <ConfirmModal isOpen={!!toDelete} onClose={() => setToDelete(null)} onConfirm={() => { if (toDelete) void remove(toDelete); }} title="Excluir ficha?" message={`A ficha de ${toDelete?.full_name ?? ''} será excluída.`} confirmLabel="Excluir" type="danger" />
    {dialog && createPortal(<div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/60 sm:p-6" role="dialog" aria-modal="true" aria-label="Ficha de crediário">
      {dialog.mode === 'new' || activeRecord ? <CreditApplicationForm key={dialog.mode === 'new' ? 'new' : `${dialog.id}-${dialog.mode}`} record={activeRecord ?? undefined} readOnly={dialog.mode === 'view'} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); setPage(1); setReload((value) => value + 1); toast.success('Ficha salva.'); }} />
        : <div className="rounded-2xl bg-white p-8 text-center dark:bg-slate-900">{recordError ? <p role="alert" className="text-red-600">Não foi possível abrir a ficha.</p> : <p role="status" className="text-slate-500">Carregando ficha...</p>}<button type="button" onClick={() => setDialog(null)} className="mt-4 text-sm font-bold text-blue-600">Fechar</button></div>}
    </div>, document.body)}
  </section>;
}
