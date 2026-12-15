import React, { useState } from 'react';
import { toast } from 'react-toastify';

interface PromptStructuredTextPanelProps {
  promptText: string;
}

/**
 * Collapsible panel displaying the generated AI prompt text with a quick copy button.
 */
export const PromptStructuredTextPanel: React.FC<PromptStructuredTextPanelProps> = ({
  promptText,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleCopyPrompt = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!promptText) return;
    navigator.clipboard.writeText(promptText).then(() => {
      toast.success('Prompt copiado para a área de transferência!');
    });
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-sm">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') setIsOpen((prev) => !prev);
        }}
        className="flex w-full items-center justify-between p-3.5 sm:p-4 text-xs font-bold text-slate-200 hover:bg-slate-900/60 transition cursor-pointer select-none"
      >
        <div className="flex items-center gap-2 min-w-0 pr-2">
          <span className="text-slate-500 text-xs transition">{isOpen ? '▾' : '▸'}</span>
          <span className="flex items-center gap-1.5 truncate">
            <span>📄</span>
            <span>Texto Estruturado do Prompt</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-95 border border-indigo-400/40 px-3 py-1 rounded-lg shadow-sm transition"
            title="Copiar prompt completo para a área de transferência"
          >
            <span>📋</span>
            <span>Copiar Prompt</span>
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="p-4 border-t border-slate-800/80 space-y-2 bg-slate-950/70">
          {!promptText ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
            </div>
          ) : (
            <pre className="max-h-[500px] overflow-y-auto rounded-lg p-3 text-[11px] leading-relaxed text-emerald-300 font-mono scrollbar-thin scrollbar-thumb-slate-700 whitespace-pre-wrap break-words select-all bg-slate-900/80 border border-slate-800">
              {promptText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
