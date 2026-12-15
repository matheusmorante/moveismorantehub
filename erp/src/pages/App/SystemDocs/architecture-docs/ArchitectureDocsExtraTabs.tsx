import React from 'react';
import {
  ARCHITECTURE_ADRS,
  DECISION_TABLE_DATA,
  EFFECT_MATRIX,
} from './architectureDocsData';

/** Aba C4 Model (níveis 1 e 2) com contêineres e integrações de infraestrutura. */
export const ArchitectureC4Tab: React.FC = () => (
  <div className="space-y-6">
    <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
        <span className="rounded-full bg-indigo-100 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
          C4 Model — Nível 1 (System Context) & Nível 2 (Containers)
        </span>
        <h3 className="mt-2 text-base font-black text-slate-800 dark:text-slate-100">
          Ecossistema e Infraestrutura Morante Hub
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Visão geral dos atores, clientes, backend serverless Supabase e serviços externos
          integrados.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900/40 dark:bg-blue-950/20 space-y-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-blue-700 dark:text-blue-300 flex items-center gap-2">
            <i className="bi bi-laptop" /> Frontend Web (SPA)
          </h4>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            React 18 + TypeScript + Vite. Interface rica para gestão, vendas, compras,
            financeiro e expedição.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20 space-y-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <i className="bi bi-phone" /> Mobile App (Offline-First)
          </h4>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            React Native + Expo + SQLite local. Executa rotas de entregas, montagens e
            vistorias sem sinal.
          </p>
        </div>

        <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4 dark:border-purple-900/40 dark:bg-purple-950/20 space-y-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-2">
            <i className="bi bi-database" /> Backend Supabase (BaaS)
          </h4>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            PostgreSQL com RLS, Triggers PL/pgSQL, Storage de Mídias e WebSockets Realtime.
          </p>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <h4 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">
          Integrações de Infraestrutura
        </h4>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs font-bold text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-2 rounded-xl border border-slate-100 p-3 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-955/30">
            <i className="bi bi-shield-check text-emerald-600 text-lg" />
            <span>SEFAZ-PR (SOAP A1 Direto)</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-100 p-3 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-955/30">
            <i className="bi bi-robot text-purple-600 text-lg" />
            <span>OCR local para chave de acesso (sem IA)</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-100 p-3 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-955/30">
            <i className="bi bi-geo-alt text-red-600 text-lg" />
            <span>Google Maps Directions API</span>
          </div>
        </div>
      </div>
    </div>
  </div>
);

/** Aba de tabelas de decisão por estado de venda e matriz global de efeitos cruzados. */
export const ArchitectureMatrixTab: React.FC = () => (
  <div className="space-y-6">
    <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
        <div>
          <h3 className="text-base font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <i className="bi bi-[#grid] bi-grid-3x3-gap-fill text-indigo-600" />
            Decision Table — Regras Condicionais por Estado de Venda
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tabela de decisão para combinações de estado, permissões de edição e movimentação
            de estoque.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:bg-slate-800">
            <tr>
              <th className="p-3.5">Estado da Entidade</th>
              <th className="p-3.5 text-center">Pode Editar?</th>
              <th className="p-3.5">Comportamento de Estoque</th>
              <th className="p-3.5 text-center">Permite Reversão?</th>
              <th className="p-3.5">Regra Canônica</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
            {DECISION_TABLE_DATA.map((row) => (
              <tr
                key={row.status}
                className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="p-3.5 font-black text-slate-800 dark:text-slate-200">
                  {row.status}
                </td>
                <td className="p-3.5 text-center font-bold">{row.edit}</td>
                <td className="p-3.5 text-slate-600 dark:text-slate-300">{row.stock}</td>
                <td className="p-3.5 text-center font-bold">{row.reverse}</td>
                <td className="p-3.5 text-slate-600 dark:text-slate-300">{row.rule}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>

    <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
        <div>
          <h3 className="text-base font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <i className="bi bi-grid-3x3-gap-fill text-indigo-600" />
            Matriz Global de Efeitos Cruzados
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mapeamento de ações do usuário x impacto em estoque x impacto financeiro x
            operação x reversibilidade.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:bg-slate-800">
            <tr>
              <th className="p-3.5">Ação do Sistema</th>
              <th className="p-3.5">Impacto em Estoque</th>
              <th className="p-3.5">Impacto Financeiro</th>
              <th className="p-3.5">Impacto Operacional</th>
              <th className="p-3.5 text-center">Reversibilidade</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
            {EFFECT_MATRIX.map((row) => (
              <tr
                key={row.action}
                className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="p-3.5 font-black text-slate-800 dark:text-slate-200">
                  {row.action}
                </td>
                <td className="p-3.5 text-slate-600 dark:text-slate-300">{row.stockEffect}</td>
                <td className="p-3.5 text-slate-600 dark:text-slate-300">{row.financialEffect}</td>
                <td className="p-3.5 text-slate-600 dark:text-slate-300">{row.operationEffect}</td>
                <td className="p-3.5 text-center">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${row.badgeColor}`}
                  >
                    {row.reversibility}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

/** Aba de Decisões Arquiteturais Registradas (ADRs). */
export const ArchitectureAdrsTab: React.FC = () => (
  <div className="space-y-4">
    <div className="rounded-3xl border border-indigo-100 bg-indigo-50/40 p-5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
      <h3 className="text-sm font-black text-indigo-900 dark:text-indigo-200 uppercase tracking-wider flex items-center gap-2">
        <i className="bi bi-bookmark-star-fill text-indigo-600" /> Decisões Arquiteturais
        Registradas (ADRs)
      </h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
        Decisões permanentes de engenharia que moldam a estrutura e garantem a integridade dos
        dados no Morante Hub.
      </p>
    </div>

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {ARCHITECTURE_ADRS.map((adr) => (
        <div
          key={adr.code}
          className="rounded-2xl border border-slate-100 bg-white p-5 shadow-md dark:border-slate-800 dark:bg-slate-900 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {adr.code}
            </span>
            <i className="bi bi-shield-lock-fill text-slate-400" />
          </div>
          <h4 className="text-sm font-black text-slate-800 dark:text-slate-100">{adr.title}</h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {adr.summary}
          </p>
          <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
            <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
              <i className="bi bi-check-circle-fill text-[10px]" /> {adr.impact}
            </p>
          </div>
        </div>
      ))}
    </div>
  </div>
);
