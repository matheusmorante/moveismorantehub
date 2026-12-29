import React, { useEffect, useRef } from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyRuleUpdate } from '../types';
import { formatAcademyDate } from '../academyProgressStorage';

interface AcademyRuleUpdatesModalProps {
  isOpen: boolean;
  updates: readonly AcademyRuleUpdate[];
  readIds: readonly string[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onOpenUpdate: (update: AcademyRuleUpdate) => void;
}

function isOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export const AcademyRuleUpdatesModal: React.FC<AcademyRuleUpdatesModalProps> = ({
  isOpen,
  updates,
  readIds,
  onClose,
  onMarkAllRead,
  onOpenUpdate,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      closeButtonRef.current?.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;

    const cleanups: Array<() => void> = [];

    if (typeof dialog.showModal !== 'function') {
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleKeyDown);
      cleanups.push(() => window.removeEventListener('keydown', handleKeyDown));
    }

    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const onPointerDown = (event: PointerEvent) => {
        pressedOutside = isOutsideDialog(event, dialog);
      };
      const onPointerUp = (event: PointerEvent) => {
        if (pressedOutside && isOutsideDialog(event, dialog)) {
          if (typeof dialog.close === 'function') dialog.close();
          else onClose();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanups.push(() => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      });
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [isOpen, onClose]);

  const unreadCount = updates.filter((item) => !readIds.includes(item.id)).length;
  const dialogAttrs = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      {...dialogAttrs}
      aria-labelledby="academy-rule-updates-title"
      onClose={() => {
        if (isOpen) onClose();
      }}
      className="academy-dialog m-auto max-h-[88dvh] w-[min(42rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-6 dark:border-slate-800">
        <div>
          <h1
            id="academy-rule-updates-title"
            className="flex items-center gap-2 text-lg font-bold text-slate-900 sm:text-xl dark:text-white"
          >
            <i className="bi bi-megaphone-fill text-amber-500" aria-hidden="true" />
            Atualizações de regras
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Veja o que mudou na rotina da loja.
          </p>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Fechar atualizações de regras"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3 sm:p-5 dark:bg-slate-950 custom-scrollbar">
        {updates.length === 0 ? (
          <p className="py-10 text-center text-sm font-medium text-slate-600 dark:text-slate-300">
            Nenhuma atualização de regra registrada ainda.
          </p>
        ) : (
          updates.map((update) => {
            const isUnread = !readIds.includes(update.id);
            return (
              <article
                key={update.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  isUnread
                    ? 'border-slate-200 border-l-4 border-l-amber-400 bg-white dark:border-slate-700 dark:border-l-amber-400 dark:bg-slate-900'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isUnread
                          ? 'bg-amber-400 text-[#3b1900] dark:bg-amber-500/30 dark:text-amber-200'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <i className="bi bi-calendar-event" aria-hidden="true" />
                      {formatAcademyDate(update.date)}
                    </span>
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {update.areaLabel}
                    </span>
                  </div>
                  {isUnread && (
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Nova
                    </span>
                  )}
                </div>

                <h2 className="mt-2.5 text-base font-bold text-slate-900 dark:text-white">
                  {keepCurrencyTogether(update.title)}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {keepCurrencyTogether(update.summary)}
                </p>

                {update.details && update.details.length > 0 && (
                  <details className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                    <summary className="cursor-pointer py-1 font-semibold">Ver detalhes</summary>
                    <ul className="mt-1 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-slate-400">
                      {update.details.map((detail) => (
                        <li key={detail}>{keepCurrencyTogether(detail)}</li>
                      ))}
                    </ul>
                  </details>
                )}

                <div className="mt-2 flex justify-start">
                  <button
                    type="button"
                    onClick={() => onOpenUpdate(update)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300"
                  >
                    Ver orientação no tópico
                    <i className="bi bi-arrow-right" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 dark:border-slate-800 sm:px-6">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {unreadCount === 0
            ? 'Todas as atualizações foram lidas.'
            : `${unreadCount} ${unreadCount === 1 ? 'atualização pendente de leitura' : 'atualizações pendentes de leitura'}.`}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="rounded-xl bg-blue-700 px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-800"
            >
              Marcar todas como lidas
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Fechar
          </button>
        </div>
      </footer>
    </dialog>
  );
};

export default AcademyRuleUpdatesModal;
