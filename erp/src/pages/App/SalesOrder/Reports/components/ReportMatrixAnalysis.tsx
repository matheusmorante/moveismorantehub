import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ABCResult } from '../utils/salesReportCalculations';
import { deriveReportScatterData } from './reportChartData';
import {
  deriveSalvadosBenchmark,
  deriveSupplierAverages,
} from './reportSupplierMetrics';
import type { deriveReportRefinementMetrics } from './reportSupplierMetrics';
import { REPORT_QUADRANTS } from './reportQuadrantPresentation';
import { ReportQuadrantProductLists } from './ReportQuadrantProductLists';
import { ReportQuadrantInsightsPopover } from './ReportQuadrantInsightsPopover';

type ReportRefinementMetrics = ReturnType<typeof deriveReportRefinementMetrics>;

interface ReportMatrixAnalysisProps {
  results: ABCResult[];
  rawResults: readonly ABCResult[];
  totalProfit: number;
  avgProfitPerItem: number;
  avgTurnoverPerItem: number;
  monthCount: number;
  refinementMetrics: ReportRefinementMetrics;
  onSelectResult: (result: ABCResult) => void;
}

export const ReportMatrixAnalysis: React.FC<ReportMatrixAnalysisProps> = ({
  results,
  rawResults,
  totalProfit,
  avgProfitPerItem,
  avgTurnoverPerItem,
  monthCount,
  refinementMetrics,
  onSelectResult,
}) => {
  const supplierAverages = useMemo(() => deriveSupplierAverages(results), [results]);
  const salvadosBenchmark = useMemo(
    () => deriveSalvadosBenchmark(rawResults),
    [rawResults]
  );
  const scatterData = useMemo(
    () => deriveReportScatterData(results, monthCount),
    [results, monthCount]
  );

  return (
    <>
      <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] shadow-premium border border-slate-100 dark:border-slate-800">
        <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-10 flex items-center justify-between">
          Matriz Giro vs Lucratividade
          <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] font-black text-slate-500">
            {refinementMetrics.active} Itens Analisados
          </span>
        </h3>
        <div className="h-[500px]">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 40, right: 120, bottom: 40, left: 40 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#f1f5f9"
                strokeOpacity={0.8}
              />
              <XAxis
                type="number"
                dataKey="x"
                name="Giro Mensal"
                fontSize={9}
                fontWeight="900"
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => val.toFixed(1)}
                domain={['auto', 'auto']}
              />
              <YAxis
                type="number"
                dataKey="y"
                name="Lucro Mensal"
                fontSize={9}
                fontWeight="900"
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => `R$ ${val.toLocaleString('pt-BR')}`}
                domain={['auto', 'auto']}
              />
              <Tooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-white dark:bg-slate-900 p-4 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col gap-1 min-w-[200px]">
                        <p className="text-[11px] font-black uppercase text-indigo-600 mb-1">
                          {data.name}
                        </p>
                        <div className="h-px bg-slate-100 dark:bg-slate-800 my-1"></div>
                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex justify-between">
                          <span className="text-slate-400 font-black uppercase text-[8px]">
                            Lucro Mensal:
                          </span>
                          {data.y.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}
                        </p>
                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex justify-between">
                          <span className="text-slate-400 font-black uppercase text-[8px]">
                            Giro Mensal:
                          </span>
                          {data.x.toFixed(1)} un.
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <ReferenceLine
                x={avgTurnoverPerItem}
                stroke="#94a3b8"
                strokeDasharray="8 8"
                strokeWidth={1}
                label={{
                  position: 'top',
                  value: `MÉD. GIRO: ${avgTurnoverPerItem.toFixed(1)} un/mês`,
                  fill: '#94a3b8',
                  fontSize: 8,
                  fontWeight: 900,
                }}
              />
              <ReferenceLine
                y={avgProfitPerItem}
                stroke="#94a3b8"
                strokeDasharray="8 8"
                strokeWidth={1}
                label={{
                  position: 'right',
                  value: `MÉD. LUCRO: ${avgProfitPerItem.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`,
                  fill: '#94a3b8',
                  fontSize: 8,
                  fontWeight: 900,
                }}
              />
              <Scatter name="Produtos" data={scatterData}>
                {scatterData.map((entry: any, index: number) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={
                      entry.quadrant === 1
                        ? '#10b981'
                        : entry.quadrant === 2
                          ? '#3b82f6'
                          : entry.quadrant === 3
                            ? '#f59e0b'
                            : '#94a3b8'
                    }
                    fillOpacity={0.8}
                  />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
          {(() => {
            const totalViewQty = results.reduce(
              (acc, curr) => acc + (curr.totalQuantity || 0),
              0
            );
            const q1ResTotal = results.filter((r) => r.quadrant === 1);
            const q1ProfitSum = q1ResTotal.reduce(
              (acc, curr) => acc + (curr.totalProfit || 0),
              0
            );
            const q1AvgProfitPerItem =
              q1ResTotal.length > 0 ? q1ProfitSum / q1ResTotal.length : 0;

            return REPORT_QUADRANTS.map((q) => {
              const qResults = results.filter((r) => r.quadrant === q.id);
              const qProfit = qResults.reduce(
                (acc, curr) => acc + (curr.totalProfit || 0),
                0
              );
              const qQty = qResults.reduce(
                (acc, curr) => acc + (curr.totalQuantity || 0),
                0
              );

              const qPerc = totalProfit > 0 ? (qProfit / totalProfit) * 100 : 0;
              const qItemsPerc =
                results.length > 0 ? (qResults.length / results.length) * 100 : 0;
              const qMonthlyProfit = qProfit / (monthCount || 1);

              const qSupplierProfitSum = qResults.reduce((acc, r) => {
                const sAvg = supplierAverages[r.supplier || 'N/A']?.avgProfit || 0;
                return acc + sAvg * (monthCount || 1);
              }, 0);

              return (
                <div
                  key={q.id}
                  className={`${q.bg} p-6 rounded-[2.5rem] border ${q.border} flex flex-col gap-2 shadow-sm transition-all hover:scale-[1.02]`}
                >
                  <div className="flex flex-col mb-2">
                    <h4
                      className={`text-[9px] font-black ${q.text} uppercase tracking-[0.2em]`}
                    >
                      {q.label}
                    </h4>
                    <span className="text-[7px] font-bold opacity-50 uppercase tracking-widest">
                      {q.sub}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <p className={`text-xl font-black ${q.valText}`}>
                      {qResults.length}{' '}
                      <span className="text-[10px] font-bold opacity-60 uppercase">
                        itens
                      </span>
                    </p>
                    <div className="flex flex-col">
                      <p className="text-[11px] font-black text-slate-800 dark:text-slate-100">
                        {qProfit.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}{' '}
                        <span className="text-[8px] font-bold opacity-30 ml-1">
                          TOTAL
                        </span>
                      </p>
                      <p className={`text-[11px] font-black ${q.text}`}>
                        {qMonthlyProfit.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}{' '}
                        <span className="text-[8px] font-bold opacity-40 ml-1">
                          / MÊS
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-col gap-0.5 mt-1 border-t border-black/5 dark:border-white/5 pt-2">
                      <p className={`text-[10px] font-black opacity-60 ${q.text}`}>
                        {qPerc.toFixed(1)}%{' '}
                        <span className="text-[8px] uppercase tracking-tighter">
                          do lucro total
                        </span>
                      </p>
                      <p className={`text-[10px] font-black opacity-60 ${q.text}`}>
                        {qItemsPerc.toFixed(1)}%{' '}
                        <span className="text-[8px] uppercase tracking-tighter">
                          da quantidade de itens
                        </span>
                      </p>
                    </div>
                    {q.id !== 1 && qResults.length > 0 && (
                      <ReportQuadrantInsightsPopover
                        qCount={qResults.length}
                        qProfit={qProfit}
                        monthCount={monthCount}
                        salvadosBenchmark={salvadosBenchmark}
                        q1AvgProfitPerItem={q1AvgProfitPerItem}
                      />
                    )}
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </div>

      <ReportQuadrantProductLists results={results} onSelectResult={onSelectResult} />
    </>
  );
};
