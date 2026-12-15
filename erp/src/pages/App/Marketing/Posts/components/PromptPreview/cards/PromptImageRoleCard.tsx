import React from 'react';
import { copyImageUrlToClipboard } from '../../../services/imageClipboardUtils';

interface PromptImageRoleCardProps {
  badgeLabel: string;
  tone: 'indigo' | 'amber';
  imageUrl?: string | null;
  imageAlt: string;
  clipboardLabel: string;
  title: string;
  subtitle: string;
  emptyPlaceholder: string;
  emptyTone?: 'danger' | 'neutral';
  onChangeClick: () => void;
}

const TONE_CLASSES = {
  indigo: {
    container: 'border-indigo-900/40',
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    changeBtn:
      'text-indigo-400 hover:text-indigo-300 bg-indigo-950/50 hover:bg-indigo-900/60 border-indigo-700/50',
    imageBorder: 'border-indigo-500',
    titleText: 'text-white leading-snug break-words',
  },
  amber: {
    container: 'border-amber-900/40',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    changeBtn:
      'text-amber-400 hover:text-amber-300 bg-amber-950/50 hover:bg-amber-900/60 border-amber-700/50',
    imageBorder: 'border-amber-500',
    titleText: 'text-slate-200 truncate',
  },
} as const;

/**
 * Displays a primary or secondary product image role slot with copy and change actions.
 */
export const PromptImageRoleCard: React.FC<PromptImageRoleCardProps> = ({
  badgeLabel,
  tone,
  imageUrl,
  imageAlt,
  clipboardLabel,
  title,
  subtitle,
  emptyPlaceholder,
  emptyTone = 'neutral',
  onChangeClick,
}) => {
  const styles = TONE_CLASSES[tone];
  const hasImage = Boolean(imageUrl);

  return (
    <div
      className={`flex flex-col justify-between rounded-xl bg-slate-950/90 border p-3 space-y-2.5 shadow-sm ${styles.container}`}
    >
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <span
          className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${styles.badge}`}
        >
          {badgeLabel}
        </span>
        <div className="flex items-center gap-1">
          {hasImage && imageUrl && (
            <button
              type="button"
              onClick={() => void copyImageUrlToClipboard(imageUrl, clipboardLabel)}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 px-1.5 py-0.5 rounded transition"
              title="Copiar imagem para colar no ChatGPT com Ctrl+V"
            >
              <span>📋</span>
              <span>Copiar</span>
            </button>
          )}
          <button
            type="button"
            onClick={onChangeClick}
            className={`inline-flex items-center gap-1 text-[10px] font-bold border px-1.5 py-0.5 rounded transition ${styles.changeBtn}`}
          >
            <span>✎</span>
            <span>Trocar</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {hasImage && imageUrl ? (
          <img
            src={imageUrl}
            alt={imageAlt}
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-lg object-cover border-2 shrink-0 shadow bg-slate-900 cursor-pointer hover:opacity-90 ${styles.imageBorder}`}
            onClick={() => void copyImageUrlToClipboard(imageUrl, clipboardLabel)}
            title="Clique para copiar a foto (Ctrl+V no ChatGPT)"
          />
        ) : (
          <div
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-lg border border-dashed flex items-center justify-center text-sm shrink-0 ${
              emptyTone === 'danger'
                ? 'border-red-500/60 bg-red-950/30 text-red-400'
                : 'border-slate-700 bg-slate-900/60 text-slate-500'
            }`}
          >
            {emptyPlaceholder}
          </div>
        )}
        <div className="min-w-0 flex-1 text-left">
          <p className={`text-xs font-bold ${styles.titleText}`} title={title}>
            {title}
          </p>
          <p className="text-[10px] text-slate-400 leading-tight mt-1">{subtitle}</p>
        </div>
      </div>
    </div>
  );
};
