import React, { Fragment, useState } from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyRelationshipGraph } from '../types';
import './academyDiagrams.css';

export function AcademyRelationshipGraphView({ graph }: { graph: AcademyRelationshipGraph }) {
  const [active, setActive] = useState<string | null>(null);
  const positions = new Map(graph.levels.flatMap((nodes, level) => (
    nodes.map(({ id, label }, index) => [id, { id, label, level, x: 100 * (index + 0.5) / nodes.length }] as const)
  )));
  const connections = graph.connections.flatMap((connection) => {
    const from = positions.get(connection.from);
    const to = positions.get(connection.to);
    if (!from || !to || to.level !== from.level + 1) return [];
    return [{ id: `${from.id}:${to.id}`, from, to, detail: connection.detail }];
  });
  const highlighted = connections.find(({ id }) => id === active);

  return (
    <figure className="academy-diagram" aria-label={graph.title}>
      <figcaption className="academy-diagram-heading">{graph.title}</figcaption>
      <div className="academy-graph-layout">
        <div aria-hidden="true" className="min-w-0">
          {graph.levels.map((nodes, level) => (
            <Fragment key={nodes[0].id}>
              {level > 0 && (
                <div className="relative h-8">
                  {connections.filter(({ to }) => to.level === level).map(({ id, from, to }) => (
                    <div key={id} data-active={active === id} className="academy-graph-edge">
                      <span className="academy-graph-edge-start" style={{ left: `${from.x}%` }} />
                      <span
                        className="academy-graph-edge-middle"
                        style={{
                          left: `${Math.min(from.x, to.x)}%`,
                          width: from.x === to.x ? '0%' : `calc(${Math.abs(from.x - to.x)}% + 2px)`,
                        }}
                      />
                      <span className="academy-graph-edge-end" style={{ left: `${to.x}%` }} />
                    </div>
                  ))}
                </div>
              )}
              <div className={nodes.length === 2 ? 'grid grid-cols-2' : 'grid'}>
                {nodes.map(({ id, label }) => (
                  <div key={id} className="mx-1 grid place-items-center rounded-lg border border-slate-300 bg-white px-2 py-2 text-center font-semibold data-[active=true]:border-blue-600 data-[active=true]:bg-blue-100 dark:border-slate-600 dark:bg-slate-800 dark:data-[active=true]:border-blue-400 dark:data-[active=true]:bg-blue-950"
                    data-active={id === highlighted?.from.id || id === highlighted?.to.id}>
                    {label}
                  </div>
                ))}
              </div>
            </Fragment>
          ))}
        </div>
        <div className="min-w-0">
          <p className="mb-1">Selecione uma ligação para destacá-la no mapa.</p>
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {connections.map(({ id, from, to, detail }) => (
              <li key={id} data-active={active === id}
                className="py-1.5 data-[active=true]:bg-blue-50 dark:data-[active=true]:bg-blue-950/60">
                <button type="button" aria-pressed={active === id}
                  onClick={() => setActive((current) => current === id ? null : id)}
                  className="min-h-11 rounded-md px-2 text-left font-semibold text-blue-800 underline decoration-blue-300 underline-offset-2 hover:text-blue-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:hover:text-blue-100 dark:focus-visible:outline-blue-300">
                  {from.label}<span aria-hidden="true"> → </span><span className="sr-only"> para </span>{to.label}
                </button>
                <p className="px-2 pb-1.5">{keepCurrencyTogether(detail)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}
