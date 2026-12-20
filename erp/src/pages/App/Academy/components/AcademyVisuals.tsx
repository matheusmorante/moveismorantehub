import React from 'react';
import { formatChartValue } from '../academyCourse';
import type { AcademyChart, AcademyRelationMap } from '../types';
import './academyDiagrams.css';

export function AcademyRelationGraph({ map }: { map: AcademyRelationMap }) {
  return (
    <figure className="academy-diagram" aria-label={map.root}>
      <div className="academy-map">
        <p className="academy-map-root">{map.root}</p>
        <ul>
          {map.items.map(({ label, icon, detail }) => (
            <li key={label}>
              <div>
                <i aria-hidden="true" className={`bi ${icon}`} />
                <div>
                  <strong>{label}</strong>
                  <p>{detail}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

export function AcademyBarChart({ chart }: { chart: AcademyChart }) {
  const { unit, values, title, caption } = chart;
  const max = Math.max(0, ...values.map((point) => point.value));
  const min = Math.min(0, ...values.map((point) => point.value));
  const span = max - min || 1;
  const zero = -min / span;
  return (
    <figure className="academy-diagram" aria-label={title}>
      <figcaption className="academy-diagram-heading">
        <i aria-hidden="true" className="bi bi-bar-chart-line" />{title}
      </figcaption>
      <dl className="academy-bars" data-unit={unit}>
        {values.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <span aria-hidden="true" className="academy-track">
                {min < 0 && <span className="academy-zero" style={{ left: `${100 * zero}%` }} />}
                <span className={value < 0 ? 'bg-orange-600 dark:bg-orange-400' : 'bg-blue-600 dark:bg-blue-400'}
                  style={{
                    left: `${100 * (Math.min(0, value) - min) / span}%`,
                    width: `${100 * Math.abs(value) / span}%`,
                  }}
                />
              </span>
              <span>{formatChartValue(value, unit)}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="academy-diagram-note">{caption}</p>
    </figure>
  );
}
