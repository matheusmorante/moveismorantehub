import React from 'react';
import { CFOP_OPTIONS } from '../../../../../utils/nfe/fiscalConstants';
import { normalizeCfop } from '../../../../../utils/nfe/fiscalCfopResolution';
import type { FiscalSelectOption } from './fiscalDefaultOptions';

interface InverseCfopMappingsCardProps {
  saleCfopOptions: FiscalSelectOption[];
  mappings: Record<string, string> | undefined;
  onUpdateMappings: (next: Record<string, string>) => void;
}

/** Gerencia mapeamentos explícitos de CFOPs de saída para CFOPs inversos de entrada em estorno. */
export function InverseCfopMappingsCard({
  saleCfopOptions,
  mappings,
  onUpdateMappings,
}: InverseCfopMappingsCardProps) {
  const [mappingSource, setMappingSource] = React.useState('');
  const [mappingTarget, setMappingTarget] = React.useState('');
  const [mappingError, setMappingError] = React.useState('');

  const addInverseMapping = () => {
    const source = normalizeCfop(mappingSource);
    const target = normalizeCfop(mappingTarget);
    if (
      !source ||
      !/^[56]\d{3}$/.test(source) ||
      !target ||
      target[0] !== (source[0] === '5' ? '1' : '2')
    ) {
      setMappingError('Informe um CFOP de saída e seu CFOP de entrada validado (5→1 ou 6→2).');
      return;
    }
    onUpdateMappings({
      ...(mappings || {}),
      [source]: target,
    });
    setMappingError('');
    setMappingSource('');
    setMappingTarget('');
  };

  const removeInverseMapping = (source: string) => {
    const next = { ...(mappings || {}) };
    delete next[source];
    onUpdateMappings(next);
  };

  return (
    <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors border-t border-slate-100 dark:border-slate-800/50">
      <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wider">
        Mapeamento de CFOPs inversos para estorno
      </h4>
      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 mb-4 leading-relaxed">
        Associe explicitamente cada CFOP de saída ao CFOP de entrada fiscalmente conferido. Nenhum
        mapeamento é criado automaticamente.
      </p>
      <div className="flex flex-wrap gap-3 items-center">
        <input
          aria-label="CFOP original de saída"
          list="sale-cfop-options"
          inputMode="numeric"
          placeholder="CFOP original (ex.: 5102)"
          value={mappingSource}
          onChange={(event) =>
            setMappingSource(event.target.value.replace(/\D/g, '').slice(0, 4))
          }
          className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm dark:text-slate-200"
        />
        <datalist id="sale-cfop-options">
          {saleCfopOptions.map((option) => (
            <option key={option.value} value={option.value} label={option.label} />
          ))}
        </datalist>
        <span aria-hidden="true" className="text-slate-500">
          →
        </span>
        <input
          aria-label="CFOP inverso de entrada"
          list="return-cfop-options"
          inputMode="numeric"
          placeholder="CFOP inverso"
          value={mappingTarget}
          onChange={(event) =>
            setMappingTarget(event.target.value.replace(/\D/g, '').slice(0, 4))
          }
          className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm dark:text-slate-200"
        />
        <button
          type="button"
          onClick={addInverseMapping}
          className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700"
        >
          Adicionar mapeamento
        </button>
      </div>
      {mappingError && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {mappingError}
        </p>
      )}
      <ul className="mt-4 space-y-2">
        {Object.entries(mappings || {}).map(([source, target]) => (
          <li
            key={source}
            className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300"
          >
            <span>
              {source} → {String(target)} ·{' '}
              {CFOP_OPTIONS.find((option) => option.value === target)?.label ||
                'Descrição não cadastrada; confira fiscalmente'}
            </span>
            <button
              type="button"
              onClick={() => removeInverseMapping(source)}
              aria-label={`Remover mapeamento ${source}`}
              className="text-red-600 hover:underline"
            >
              Remover
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
