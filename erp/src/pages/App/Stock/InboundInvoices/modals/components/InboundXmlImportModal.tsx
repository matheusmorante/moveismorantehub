import React, { useState, useRef, useEffect } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { inboundXmlUploadFormSchema } from '../../../../../../../../shared-utils/fileFormSchemas';
import { inboundXmlFormSchema } from '../../../../../../../../shared-utils/lookupFormSchemas';
import { importInboundInvoiceXml } from '@/pages/utils/inboundNfe/inboundInvoicesService';
import { InboundDuplicateKeyAlertModal } from './InboundDuplicateKeyAlertModal';
import type { InboundInvoice } from '@/pages/utils/inboundNfe/inboundNfeTypes';

interface InboundXmlImportModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onImportSuccess: (invoice: InboundInvoice) => void;
}

interface PendingXmlReplacement {
  readonly xml: string;
  readonly existingInvoice: InboundInvoice;
  readonly incomingInvoice: InboundInvoice;
}

export const InboundXmlImportModal: React.FC<InboundXmlImportModalProps> = ({
  isOpen,
  onClose,
  onImportSuccess,
}) => {
  const [xmlText, setXmlText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingXmlReplacement, setPendingXmlReplacement] = useState<PendingXmlReplacement | null>(null);
  const form = useZodForm(inboundXmlFormSchema, { xml: xmlText });
  const fileForm = useZodForm(inboundXmlUploadFormSchema, { file: undefined as unknown as File });
  const operationInFlight = useRef(false);
  const readRevision = useRef(0);
  const [isReading, setIsReading] = useState(false);
  const busy = isLoading || isReading;
  const isDuplicateConfirmationOpen = Boolean(pendingXmlReplacement);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingXmlReplacement) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, pendingXmlReplacement]);

  useEffect(() => {
    if (isOpen) {
      setXmlText('');
      setPendingXmlReplacement(null);
    }
  }, [isOpen]);

  useEffect(() => { return () => { readRevision.current += 1; }; }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file || operationInFlight.current) return;
    operationInFlight.current = true;
    const revision = ++readRevision.current;
    setIsReading(true);
    try {
      await fileForm.validateAndRun({ file }, async ({ file: selected }) => {
        const content = await selected.text();
        if (readRevision.current === revision) setXmlText(content);
      }, (errors) => toast.error(Object.values(flattenFormErrors(errors))[0]));
    } catch (error: unknown) {
      if (readRevision.current === revision) toast.error(error instanceof Error ? error.message : 'Não foi possível ler o XML.');
    } finally {
      operationInFlight.current = false;
      setIsReading(false);
      input.value = '';
    }
  };

  const handleProcessImport = async () => {
    if (operationInFlight.current) return;
    operationInFlight.current = true;
    try {
      await form.validateAndRun({ xml: xmlText }, async (validated) => {
        await importAndHandleResult(validated.xml);
      }, (errors) => toast.error(Object.values(flattenFormErrors(errors))[0]));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao importar XML da NF-e de entrada.');
    } finally {
      operationInFlight.current = false;
      setIsLoading(false);
    }
  };

  async function importAndHandleResult(xml: string, confirmedExistingInvoice?: InboundInvoice) {
    setIsLoading(true);
    try {
      const imported = confirmedExistingInvoice
        ? await importInboundInvoiceXml(xml, { confirmedExistingInvoice })
        : await importInboundInvoiceXml(xml);
      setPendingXmlReplacement(null);
      toast.success(
        confirmedExistingInvoice
          ? `NF-e #${imported.nfeNumber} substituída pelo XML confirmado.`
          : `NF-e #${imported.nfeNumber} de ${imported.emitterName} importada com sucesso!`
      );
      onImportSuccess(imported);
      onClose();
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        error.name === 'InboundInvoiceXmlAlreadyRegisteredError' &&
        'invoice' in error
      ) {
        setPendingXmlReplacement(null);
        toast.info(error.message);
        onImportSuccess((error as Error & { invoice: InboundInvoice }).invoice);
        onClose();
        return;
      }
      if (
        error instanceof Error &&
        error.name === 'InboundInvoiceXmlReplacementConfirmationRequiredError' &&
        'existingInvoice' in error &&
        'incomingInvoice' in error
      ) {
        const confirmationError = error as Error & {
          existingInvoice: InboundInvoice;
          incomingInvoice: InboundInvoice;
        };
        setPendingXmlReplacement({
          xml,
          existingInvoice: confirmationError.existingInvoice,
          incomingInvoice: confirmationError.incomingInvoice,
        });
        if (confirmedExistingInvoice) {
          toast.warn('Esta NF-e mudou desde a confirmação. Confira a versão atual e confirme a substituição novamente.');
        }
        return;
      }
      toast.error(error instanceof Error ? error.message : 'Erro ao importar XML da NF-e de entrada.');
    } finally {
      setIsLoading(false);
    }
  }

  const confirmPendingXmlReplacement = async () => {
    const pending = pendingXmlReplacement;
    if (!pending || operationInFlight.current) return;
    operationInFlight.current = true;
    try {
      await importAndHandleResult(pending.xml, pending.existingInvoice);
    } finally {
      operationInFlight.current = false;
      setIsLoading(false);
    }
  };

  const cancelPendingXmlReplacement = () => setPendingXmlReplacement(null);

  return (
    <>
    <div
      className="fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="xml-import-modal-title"
    >
      <button
        type="button"
        aria-label="Fechar"
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm cursor-default"
        onClick={onClose}
      />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-900 animate-in fade-in zoom-in-95 border border-slate-100 dark:border-slate-800">
        <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-600">
              <i className="bi bi-filetype-xml text-xl" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="xml-import-modal-title"
                className="text-base font-black text-slate-800 dark:text-slate-100"
              >
                Importar XML de NF-e de Entrada
              </h2>
              <p className="text-xs text-slate-400">
                Carregue o arquivo XML da nota fiscal emitida pelo fornecedor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <input
            type="file"
            ref={fileInputRef}
            accept=".xml,text/xml"
            className="hidden"
            onChange={handleFileChange}
            disabled={busy}
          />

          <button
            type="button"
            aria-label="Selecionar arquivo XML de NF-e da máquina"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/30 transition-all dark:border-slate-800 dark:hover:border-emerald-500/50 dark:hover:bg-emerald-950/10"
          >
            <i className="bi bi-cloud-upload text-3xl text-emerald-600 mb-2" aria-hidden="true" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              Clique para selecionar o arquivo XML da NF-e
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              Suporte a NF-e Modelo 55 (Layout 4.00 da SEFAZ)
            </span>
          </button>

          <div>
            <label
              htmlFor="xml-paste-textarea"
              className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5"
            >
              Ou cole o XML da NF-e diretamente:
            </label>
            <textarea
              id="xml-paste-textarea"
              rows={6}
              aria-label="Conteúdo do XML da nota fiscal"
              disabled={busy}
              value={xmlText}
              onChange={(e) => setXmlText(e.target.value)}
              placeholder="<nfeProc versao='4.00'>...</nfeProc>"
              className="w-full resize-y rounded-none border-0 border-b-2 border-slate-200 bg-transparent px-1 py-3 font-mono text-[11px] text-slate-700 outline-none transition-colors focus:border-emerald-500 focus:ring-0 dark:border-slate-800 dark:bg-transparent dark:text-slate-200"
            />
          </div>
        </div>

        <footer className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-955/40">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-xs font-black uppercase text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleProcessImport()}
            disabled={busy || !xmlText.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-50 transition-all cursor-pointer"
          >
            {isReading ? 'Lendo XML...' : isLoading ? 'Importando...' : 'Processar e Salvar'}
          </button>
        </footer>
      </div>
    </div>
    <InboundDuplicateKeyAlertModal
      isOpen={isDuplicateConfirmationOpen}
      duplicateKey={pendingXmlReplacement?.existingInvoice.nfeKey || ''}
      existingInvoice={pendingXmlReplacement?.existingInvoice}
      incomingInvoice={pendingXmlReplacement?.incomingInvoice}
      isBusy={isLoading}
      onClose={cancelPendingXmlReplacement}
      onConfirm={() => { void confirmPendingXmlReplacement(); }}
    />
    </>
  );
};

export default InboundXmlImportModal;
