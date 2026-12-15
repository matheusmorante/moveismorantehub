import React from 'react';

interface ProductAutocompleteAiSuggestionBarProps {
  onAcceptSuggestion?: () => void;
  onRejectSuggestion?: () => void;
}

export const ProductAutocompleteAiSuggestionBar: React.FC<
  ProductAutocompleteAiSuggestionBarProps
> = ({ onAcceptSuggestion, onRejectSuggestion }) => (
  <div className="flex items-center justify-between mt-1.5 px-1">
    <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">
      <i className="bi bi-stars text-amber-500 text-xs" />
      Sugestão de IA
    </span>
    <div className="flex items-center gap-1.5">
      {onAcceptSuggestion && (
        <button
          type="button"
          aria-label="Aceitar sugestão da IA"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onAcceptSuggestion();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
          title="Aceitar sugestão da IA"
        >
          <i className="bi bi-check-lg" />
          Aceitar
        </button>
      )}
      {onRejectSuggestion && (
        <button
          type="button"
          aria-label="Recusar sugestão da IA"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRejectSuggestion();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-300 transition-colors"
          title="Recusar sugestão da IA"
        >
          <i className="bi bi-x-lg text-[10px]" />
          Recusar
        </button>
      )}
    </div>
  </div>
);
