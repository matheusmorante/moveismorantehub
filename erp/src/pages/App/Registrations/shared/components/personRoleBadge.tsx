import React from 'react';

export const getPersonRoleBadge = (role?: string) => {
  switch (role) {
    case 'administrator':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
          <i className="bi bi-shield-shaded text-[10px]" />
          Administrador
        </span>
      );
    case 'manager':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
          <i className="bi bi-briefcase-fill text-[10px]" />
          Gestor
        </span>
      );
    case 'seller':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          <i className="bi bi-tag-fill text-[10px]" />
          Vendedor
        </span>
      );
    case 'deliverer':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
          <i className="bi bi-truck text-[10px]" />
          Entregador / Montador
        </span>
      );
    case 'accountant':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
          <i className="bi bi-calculator-fill text-[10px]" />
          Contador
        </span>
      );
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
          <i className="bi bi-slash-circle text-[10px]" />
          Sem Acesso
        </span>
      );
    default:
      return null;
  }
};
