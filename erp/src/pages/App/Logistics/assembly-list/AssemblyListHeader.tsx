import React from 'react';

interface AssemblyListHeaderProps {
  isStandalone: boolean;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onRefresh: () => void;
  onShareWhatsApp: () => void;
  onAddShowcase: () => void;
}

/** Cabeçalho da lista/agenda de montagens com busca, impressão e compartilhamento. */
export const AssemblyListHeader: React.FC<AssemblyListHeaderProps> = ({
  isStandalone,
  searchTerm,
  onSearchChange,
  onRefresh,
  onShareWhatsApp,
  onAddShowcase,
}) => (
  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
    <div>
      <h1 className="text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight">
        {isStandalone ? 'Montagem no Depósito' : 'Lista de Montagens'}
      </h1>
      <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">
        {isStandalone
          ? 'Visualização em Tempo Real'
          : 'Montagens agendadas para hoje e próximos dias'}
      </p>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative flex-1 md:flex-none">
        <i className="bi bi-search absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar..."
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl pl-11 pr-4 py-3 text-sm font-bold shadow-sm focus:ring-4 focus:ring-blue-500/10 transition-all w-full md:w-60 outline-none"
        />
      </div>
      {isStandalone && (
        <button
          onClick={onRefresh}
          className="p-3 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl text-slate-400 hover:text-blue-600 transition-all shadow-sm active:scale-95"
          title="Recarregar lista"
        >
          <i className="bi bi-arrow-clockwise text-lg" />
        </button>
      )}
      {!isStandalone && (
        <div className="flex items-center gap-2 w-full md:w-auto">
          <button
            onClick={onShareWhatsApp}
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-4 bg-[#25D366] text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-[#128C7E] active:scale-95 transition-all outline-none"
          >
            <i className="bi bi-whatsapp" />
            WhatsApp
          </button>
          <button
            onClick={() => window.open('/logistics/assembly-print', '_blank')}
            className="p-4 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all outline-none"
          >
            <i className="bi bi-printer text-lg" />
          </button>
          <button
            onClick={onAddShowcase}
            className="p-4 bg-blue-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-100 dark:shadow-none hover:bg-blue-700 active:scale-95 transition-all"
          >
            <i className="bi bi-plus-lg text-lg" />
          </button>
        </div>
      )}
    </div>
  </div>
);
