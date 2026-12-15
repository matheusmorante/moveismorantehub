import React from 'react';
import { copyImageUrlToClipboard } from '../../../services/imageClipboardUtils';
import type { CopyablePostAssetItem } from '../utils/buildCopyablePostAssets';

interface PromptCopyableAssetCardProps {
  item: CopyablePostAssetItem;
  onChangeOpenView?: () => void;
}

/**
 * Individual card displaying a copyable image or official marketing asset for AI prompts.
 */
export const PromptCopyableAssetCard: React.FC<PromptCopyableAssetCardProps> = ({
  item,
  onChangeOpenView,
}) => (
  <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 hover:border-slate-700 transition group">
    <div className="relative w-14 h-14 rounded-md border border-slate-700/80 bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center shadow-inner">
      <img
        src={item.url}
        alt={item.title}
        className={`w-full h-full ${item.aspectClass}`}
        loading="lazy"
        onError={(event) => {
          if (item.fallbackUrl && event.currentTarget.src !== item.fallbackUrl) {
            event.currentTarget.src = item.fallbackUrl;
          }
        }}
      />
      <span className="absolute top-0.5 left-0.5 bg-black/80 text-white font-mono text-[9px] font-bold px-1 rounded">
        #{item.order}
      </span>
    </div>

    <div className="min-w-0 flex-1 text-left">
      <span
        className={`inline-block text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${item.badgeColor}`}
      >
        {item.badge}
      </span>
      <p className="text-xs font-bold text-slate-100 truncate mt-0.5" title={item.title}>
        {item.title}
      </p>
      <p className="text-[10px] text-slate-400 truncate leading-tight">{item.subtitle}</p>
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => void copyImageUrlToClipboard(item.url, item.label)}
          className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-95 border border-indigo-400/40 px-2 py-0.5 rounded shadow-sm transition"
          title="Copiar imagem para colar no ChatGPT com Ctrl+V"
        >
          <span>📋</span>
          <span>Copiar Imagem</span>
        </button>

        {item.canChange && onChangeOpenView && (
          <button
            type="button"
            onClick={onChangeOpenView}
            className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-950/60 hover:bg-amber-900/80 border border-amber-500/40 px-2 py-0.5 rounded shadow-sm transition"
            title="Trocar por outra foto cadastrada do produto"
          >
            <span>✎</span>
            <span>Trocar Foto</span>
          </button>
        )}
      </div>
    </div>
  </div>
);
