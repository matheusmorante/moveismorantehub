import React from 'react';

interface PromptContextSummaryProps {
  productName: string;
  catalogUrl?: string;
  campaignName: string;
}

/**
 * Displays the selected product, catalog URL, and active campaign in the prompt preview.
 */
export const PromptContextSummary: React.FC<PromptContextSummaryProps> = ({
  productName,
  catalogUrl,
  campaignName,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800/80 p-3 rounded-xl text-xs">
    <div className="min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
        Produto Selecionado
      </span>
      <p className="font-bold text-slate-100 truncate text-sm mt-0.5" title={productName}>
        {productName}
      </p>
      {catalogUrl && (
        <a
          href={catalogUrl}
          target="_blank"
          rel="noreferrer"
          className="text-[10px] text-indigo-400 hover:underline font-mono truncate block mt-0.5 max-w-md"
          title={catalogUrl}
        >
          {catalogUrl}
        </a>
      )}
    </div>

    <div className="flex items-center gap-3">
      <div className="text-right">
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
          Campanha
        </span>
        <span className="text-xs font-bold text-indigo-300">{campaignName}</span>
      </div>
    </div>
  </div>
);
