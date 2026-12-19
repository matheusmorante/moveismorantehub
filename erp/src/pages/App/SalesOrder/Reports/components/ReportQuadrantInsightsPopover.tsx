import React from 'react';

interface ReportQuadrantInsightsPopoverProps {
  qCount: number;
  qProfit: number;
  monthCount: number;
  salvadosBenchmark: number | null | undefined;
  q1AvgProfitPerItem: number;
}

export const ReportQuadrantInsightsPopover: React.FC<ReportQuadrantInsightsPopoverProps> = ({
  qCount,
  qProfit,
  monthCount,
  salvadosBenchmark,
  q1AvgProfitPerItem,
}) => (
  <div className="mt-4 pt-2 -mx-2">
    <div className="relative group/insight">
      <button className="flex items-center gap-2 px-3 py-2 bg-white/40 dark:bg-black/10 hover:bg-white dark:hover:bg-indigo-600 hover:text-white rounded-xl border border-black/5 dark:border-white/5 transition-all cursor-help">
        <i className="bi bi-lightbulb-fill text-amber-500 group-hover/insight:text-white text-[10px]"></i>
        <span className="text-[8px] font-black uppercase tracking-widest">Ver Insights</span>
      </button>

      <div className="absolute bottom-full left-0 mb-3 w-[400px] p-8 bg-white dark:bg-slate-900 rounded-[3rem] shadow-2xl border border-slate-100 dark:border-slate-800 opacity-0 invisible group-hover/insight:opacity-100 group-hover/insight:visible transition-all z-50 transform translate-y-2 group-hover/insight:translate-y-0">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center">
            <i className="bi bi-graph-up-arrow text-indigo-600 dark:text-indigo-400 text-lg"></i>
          </div>
          <div>
            <h5 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest leading-none mb-1">
              Análise de Potencial
            </h5>
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
              Simulações de Melhoria de Margem
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div
            className={`flex flex-col gap-4 ${!salvadosBenchmark ? 'opacity-30 grayscale pointer-events-none' : ''}`}
          >
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-4 bg-indigo-500 rounded-full"></div>
              <h6 className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-widest">
                Padrão SALVADOS
              </h6>
            </div>
            <p className="text-[8px] font-bold text-slate-400 uppercase leading-tight mb-2">
              {salvadosBenchmark
                ? 'Simula elevar itens para o lucro médio do fornecedor Salvados.'
                : 'Fornecedor SALVADOS não encontrado neste relatório.'}
            </p>

            {salvadosBenchmark &&
              [100, 50, 25].map((perc) => {
                const ratio = perc / 100;
                const scenarioProfit =
                  qCount * ratio * salvadosBenchmark * (monthCount || 1) + qProfit * (1 - ratio);
                const profitIncrease = scenarioProfit - qProfit;
                const monthlyIncrease = profitIncrease / (monthCount || 1);

                return (
                  <div
                    key={perc}
                    className="bg-slate-50 dark:bg-slate-955 p-3 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-indigo-500/20 transition-all"
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[9px] font-black text-slate-600">{perc}% dos itens</span>
                      <span className="text-[9px] font-black text-emerald-600">
                        +
                        {monthlyIncrease.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                          maximumFractionDigits: 0,
                        })}
                        /mês
                      </span>
                    </div>
                    <div className="h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500" style={{ width: `${perc}%` }}></div>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-4 bg-emerald-500 rounded-full"></div>
              <h6 className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-widest">
                Meta Estrela (Q1)
              </h6>
            </div>
            <p className="text-[8px] font-bold text-slate-400 uppercase leading-tight mb-2">
              Simula elevar itens para a média geral dos melhores itens (Q1).
            </p>

            {[100, 50, 25].map((perc) => {
              const ratio = perc / 100;
              const scenarioProfit =
                qCount * ratio * q1AvgProfitPerItem + qProfit * (1 - ratio);
              const profitIncrease = scenarioProfit - qProfit;
              const monthlyIncrease = profitIncrease / (monthCount || 1);

              return (
                <div
                  key={perc}
                  className="bg-slate-50 dark:bg-slate-955 p-3 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-emerald-500/20 transition-all"
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[9px] font-black text-slate-600">{perc}% dos itens</span>
                    <span className="text-[9px] font-black text-emerald-600">
                      +
                      {monthlyIncrease.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                        maximumFractionDigits: 0,
                      })}
                      /mês
                    </span>
                  </div>
                  <div className="h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${perc}%` }}></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-4">
            {salvadosBenchmark ? (
              <div className="p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-2xl">
                <p className="text-[8px] font-black text-indigo-500 uppercase tracking-[0.2em] mb-1">
                  Média SALVADOS
                </p>
                <p className="text-[11px] font-black text-slate-800 dark:text-slate-100">
                  R$ {salvadosBenchmark.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} / item
                </p>
              </div>
            ) : (
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl">
                <p className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">
                  Média SALVADOS
                </p>
                <p className="text-[11px] font-black text-slate-400 italic">Não disponível</p>
              </div>
            )}
            <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-2xl">
              <p className="text-[8px] font-black text-emerald-500 uppercase tracking-[0.2em] mb-1">
                Média Estrela (Q1)
              </p>
              <p className="text-[11px] font-black text-slate-800 dark:text-slate-100">
                R${' '}
                {(q1AvgProfitPerItem / (monthCount || 1)).toLocaleString('pt-BR', {
                  maximumFractionDigits: 0,
                })}{' '}
                / item
              </p>
            </div>
          </div>
        </div>

        <div className="absolute -bottom-2 left-6 w-4 h-4 bg-white dark:bg-slate-900 border-r border-b border-slate-100 dark:border-slate-800 rotate-45"></div>
      </div>
    </div>
  </div>
);
