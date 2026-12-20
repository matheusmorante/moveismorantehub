import React from 'react';
import type { AcademyFlowDiagram } from '../types';
import './academyDiagrams.css';

export function AcademyFlowDiagramView({ diagram }: { diagram: AcademyFlowDiagram }) {
  const { nodes, decision, title, caption } = diagram;
  const branches = decision?.branches ?? [];
  return (
    <figure className="academy-diagram" aria-label={title}>
      <figcaption className="academy-diagram-heading">
        <i className="bi bi-diagram-3" aria-hidden="true" />
        {title}
      </figcaption>
      {nodes.length > 0 && (
        <ol className="academy-path">
          {nodes.map((node, index) => (
            <li key={node.id} data-tone={node.tone ?? 'default'}>
              <span className="academy-node" aria-hidden="true">
                {node.icon ? <i className={`bi ${node.icon}`} /> : index + 1}
              </span>
              <div>
                <strong>{node.label}</strong>
                {node.detail && <p>{node.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {decision && branches.length > 0 && (
        <div className="academy-decision" data-columns={branches.length <= 3}>
          <p className="academy-question">
            <i className="bi bi-signpost-split" aria-hidden="true" />
            {decision.question}
          </p>
          <ul className="academy-outcomes">
            {branches.map((branch) => (
              <li key={branch.condition} data-tone={branch.tone ?? 'default'}>
                <div>
                  <span className="academy-condition">{branch.condition}</span>
                  <strong>{branch.target}</strong>
                  {branch.detail && <p>{branch.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {caption && <p className="academy-diagram-note">{caption}</p>}
    </figure>
  );
}

export default AcademyFlowDiagramView;
