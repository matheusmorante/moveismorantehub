import React, { useState } from 'react';
import SectionCard from '../../../components/display/SectionCard';
import { systemDocumentation } from './systemDocumentation';
import DocumentationFlow from './DocumentationFlow';
import EngineeringImpactMap from './EngineeringImpactMap';
import { engineeringImpactMaps } from './engineeringImpactMaps';
import {
  ArchitectureAdrsTab,
  ArchitectureC4Tab,
  ArchitectureMatrixTab,
} from './architecture-docs/ArchitectureDocsExtraTabs';

type ArchitectureTab = 'diagrams' | 'matrix' | 'c4' | 'adrs';

const ARCHITECTURE_TABS: ReadonlyArray<{ id: ArchitectureTab; icon: string; label: string }> = [
  { id: 'diagrams', icon: 'bi-diagram-3-fill', label: 'Módulos & Estados' },
  { id: 'c4', icon: 'bi-boxes', label: 'Arquitetura C4' },
  { id: 'matrix', icon: 'bi-table', label: 'Efeitos & Decisões' },
  { id: 'adrs', icon: 'bi-journal-code', label: 'ADRs' },
];

export const ArchitectureDocsSection: React.FC = () => {
  const [selectedTab, setSelectedTab] = useState<ArchitectureTab>('diagrams');

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/50 p-6 shadow-sm dark:border-indigo-900/40 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-white shadow-sm">
              <i className="bi bi-cpu-fill" /> Arquitetura & Modelagem de Negócio
            </span>
            <h2 className="mt-2 text-xl font-black text-slate-800 dark:text-slate-100">
              Modelagem do Sistema & Engenharia de Software
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Especificação técnica para desenvolvedores, orquestradores e agentes de IA. Contém C4
              Model, máquinas de estado, matrizes de efeito de ações, tabelas de decisão, fórmulas
              de custo (CMPM/CMV) e Decisões de Arquitetura (ADRs).
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-2xl border border-indigo-100 bg-white/80 p-1.5 backdrop-blur-sm dark:border-indigo-900/50 dark:bg-slate-900">
            {ARCHITECTURE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTab(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-black transition-all ${
                  selectedTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-600 hover:bg-indigo-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <i className={`bi ${tab.icon} mr-1`} /> {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {selectedTab === 'diagrams' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {systemDocumentation.map((section) => (
              <SectionCard
                key={section.title}
                title={section.title}
                icon={`bi ${section.icon}`}
                iconBg="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600"
              >
                <div className="space-y-4">
                  <p className="text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                    {section.summary}
                  </p>
                  <div className="space-y-2">
                    <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                      <i className="bi bi-shield-check" /> Regras de Orquestração
                    </h4>
                    <ul className="space-y-1.5">
                      {section.rules.map((rule) => (
                        <li
                          key={rule}
                          className="flex gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400"
                        >
                          <i className="bi bi-caret-right-fill text-indigo-500 shrink-0 text-[10px] mt-1" />
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {engineeringImpactMaps[section.title] && (
                    <EngineeringImpactMap impacts={engineeringImpactMaps[section.title]} />
                  )}
                  <DocumentationFlow steps={section.flow} />
                </div>
              </SectionCard>
            ))}
          </div>
        </div>
      )}

      {selectedTab === 'c4' && <ArchitectureC4Tab />}
      {selectedTab === 'matrix' && <ArchitectureMatrixTab />}
      {selectedTab === 'adrs' && <ArchitectureAdrsTab />}
    </div>
  );
};

export default ArchitectureDocsSection;
