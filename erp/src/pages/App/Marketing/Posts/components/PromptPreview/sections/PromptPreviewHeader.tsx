import React from 'react';

interface PromptPreviewHeaderProps {
  isFocused?: boolean;
  onToggleFocus?: () => void;
  onOpenChatGpt: (event: React.MouseEvent) => void;
  onDownloadZip: () => void;
  canDownloadZip: boolean;
  downloadingZip: boolean;
}

/**
 * Header toolbar for the AI post prompt preview panel.
 */
export const PromptPreviewHeader: React.FC<PromptPreviewHeaderProps> = ({
  isFocused,
  onToggleFocus,
  onOpenChatGpt,
  onDownloadZip,
  canDownloadZip,
  downloadingZip,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
    <div className="flex items-center gap-2">
      <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white flex items-center gap-1.5">
        <span>🖼️</span>
        <span>Preview de Prompt e Assets usados</span>
      </h3>

      {onToggleFocus && (
        <button
          type="button"
          onClick={onToggleFocus}
          className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white transition"
          title={isFocused ? 'Restaurar layout padrão em duas colunas' : 'Expandir Preview (Modo Foco)'}
        >
          <span>{isFocused ? '⤡ Restaurar' : '⤢ Expandir'}</span>
        </button>
      )}
    </div>

    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onOpenChatGpt}
        className="flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-950/60 hover:bg-emerald-900/80 px-3.5 py-1.5 text-xs font-bold text-emerald-200 shadow transition active:scale-95"
        title="Abrir o Projeto Criador de Post no ChatGPT em segundo plano (sem sair desta página)"
      >
        <span>🤖</span>
        <span>Projeto ChatGPT</span>
      </button>

      <button
        type="button"
        onClick={onDownloadZip}
        disabled={!canDownloadZip || downloadingZip}
        className="flex items-center gap-1.5 rounded-lg border border-indigo-500/70 bg-indigo-600 hover:bg-indigo-500 px-3.5 py-1.5 text-xs font-bold text-white shadow transition disabled:cursor-not-allowed disabled:opacity-40"
        title="Baixar arquivo ZIP com o pacote do prompt e assets para o ChatGPT/OpenAI"
      >
        {downloadingZip ? (
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
        ) : (
          <span>📦</span>
        )}
        <span>{downloadingZip ? 'Montando ZIP...' : 'Baixar ZIP'}</span>
      </button>
    </div>
  </div>
);
