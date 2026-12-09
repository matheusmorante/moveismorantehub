import { useEffect } from 'react';
import type { InboundInvoice } from '@/pages/utils/inboundNfe/inboundNfeTypes';
import { formatCurrency } from '@/pages/utils/shared/formatters';

interface InboundDuplicateKeyAlertModalProps {
  readonly isOpen: boolean;
  readonly duplicateKey: string;
  readonly existingInvoice?: InboundInvoice | null;
  readonly incomingInvoice?: InboundInvoice | null;
  readonly isBusy?: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

const formatKeyChunked = (key: string): string => {
  const clean = key.replace(/\D/g, '');
  if (!clean) return key;
  return clean.match(/.{1,4}/g)?.join(' ') || clean;
};

export function InboundDuplicateKeyAlertModal({
  isOpen,
  duplicateKey,
  existingInvoice,
  incomingInvoice,
  isBusy = false,
  onClose,
  onConfirm,
}: InboundDuplicateKeyAlertModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1000005] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duplicate-key-modal-title"
    >
      <button
        type="button"
        aria-label="Fechar alerta"
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm cursor-default"
        onClick={() => { if (!isBusy) onClose(); }}
      />
      <section className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-amber-200 dark:border-amber-900/40 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <i className="bi bi-exclamation-triangle-fill text-2xl" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h3
              id="duplicate-key-modal-title"
              className="text-lg font-black text-slate-800 dark:text-slate-100"
            >
              XML diferente para esta NF-e
            </h3>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Esta chave já está cadastrada, mas o conteúdo do XML enviado é diferente. Deseja substituir os dados fiscais e os itens desta nota pelo novo XML? Os vínculos de produtos dos itens antigos também serão removidos. Esta ação não mescla as versões.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Fechar"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <i className="bi bi-x-lg text-lg" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-900/30 dark:bg-amber-950/20">
            <span className="block text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Chave de Acesso
            </span>
            <span className="mt-1 block font-mono text-xs font-bold text-amber-900 dark:text-amber-200 break-all">
              {formatKeyChunked(duplicateKey)}
            </span>
          </div>

          {existingInvoice && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-955 space-y-2 text-xs">
              <div className="flex justify-between items-center border-b border-slate-200/60 pb-2 dark:border-slate-800">
                <span className="font-black text-slate-800 dark:text-slate-200">
                  Cadastrada: NF-e #{existingInvoice.nfeNumber || 'S/N'} (Série {existingInvoice.series || '1'})
                </span>
                <span className="font-black text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(existingInvoice.totalInvoice || 0)}
                </span>
              </div>
              <div className="space-y-1 pt-1 text-slate-600 dark:text-slate-400">
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  {existingInvoice.emitterName || 'Emitente não informado'}
                </p>
                <p className="text-[11px]">
                  CNPJ: {existingInvoice.emitterCnpj || 'Não informado'}
                </p>
              </div>
            </div>
          )}
          {incomingInvoice && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-950/30 space-y-2 text-xs">
              <div className="flex justify-between items-center border-b border-blue-200/70 pb-2 dark:border-blue-900/50">
                <span className="font-black text-blue-900 dark:text-blue-100">
                  Novo XML: NF-e #{incomingInvoice.nfeNumber || 'S/N'} (Série {incomingInvoice.series || '1'})
                </span>
                <span className="font-black text-blue-700 dark:text-blue-300">
                  {formatCurrency(incomingInvoice.totalInvoice || 0)}
                </span>
              </div>
              <div className="space-y-1 pt-1 text-slate-600 dark:text-slate-400">
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  {incomingInvoice.emitterName || 'Emitente não informado'}
                </p>
                <p className="text-[11px]">CNPJ: {incomingInvoice.emitterCnpj || 'Não informado'}</p>
              </div>
            </div>
          )}
          {existingInvoice &&
            (existingInvoice.status === 'received' || Boolean(existingInvoice.receiptId)) && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                O recebimento já registrado no estoque será mantido. A substituição atualiza o XML e os dados da nota, mas não desfaz nem refaz esse recebimento.
              </p>
            )}
        </div>

        <footer className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-xs font-black uppercase tracking-wider text-slate-700 shadow-sm hover:bg-slate-50 transition-all cursor-pointer disabled:cursor-wait disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy || !incomingInvoice}
            className="w-full sm:w-auto rounded-xl bg-amber-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-sm hover:bg-amber-700 transition-all cursor-pointer disabled:cursor-wait disabled:opacity-50"
          >
            {isBusy ? 'Substituindo...' : 'Confirmar substituição'}
          </button>
        </footer>
      </section>
    </div>
  );
}

export default InboundDuplicateKeyAlertModal;
