import React, { useMemo, useState } from 'react';
import { matchesSearchText } from '@/pages/utils/textUtils';
import type { NfeItemCfopOption } from '../domain/itemFiscalCfopOptions';
import type { NfeItemFiscal } from '../NfeItemsSection';

interface NfeItemCfopAutocompleteProps {
  itemIndex: number;
  selectedCfop: string;
  hasCfopError: boolean;
  cfopOptions: readonly NfeItemCfopOption[];
  cfopContextMessage?: string;
  onUpdateFiscal: (field: keyof NfeItemFiscal, value: string) => void;
  onClearFieldError?: () => void;
  onMarkAdvancedChanged: () => void;
  onSaveAdvancedChanges: () => void;
}

/** Campo com busca e diagnóstico de matriz fiscal para seleção do CFOP do item da NF-e. */
export const NfeItemCfopAutocomplete: React.FC<NfeItemCfopAutocompleteProps> = ({
  itemIndex,
  selectedCfop,
  hasCfopError,
  cfopOptions,
  cfopContextMessage,
  onUpdateFiscal,
  onClearFieldError,
  onMarkAdvancedChanged,
  onSaveAdvancedChanges,
}) => {
  const [cfopSearch, setCfopSearch] = useState<string | null>(null);
  const [activeCfopReason, setActiveCfopReason] = useState<string | null>(null);

  const selectedCfopAvailable = cfopOptions.some(
    (option) => option.value === selectedCfop && !option.disabled
  );
  const visibleCfopOptions = useMemo(() => {
    const search = cfopSearch?.trim().toLocaleLowerCase('pt-BR') || '';
    return search
      ? cfopOptions.filter(
          (option) =>
            option.value === selectedCfop || matchesSearchText(option.label, search)
        )
      : cfopOptions;
  }, [cfopOptions, cfopSearch, selectedCfop]);

  return (
    <div>
      <label
        htmlFor={`nfe-item-cfop-${itemIndex}`}
        className={`text-[10px] font-black uppercase tracking-wider block mb-1 ${
          hasCfopError ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-400'
        }`}
      >
        CFOP{' '}
        <span aria-hidden="true" className="text-rose-600">
          *
        </span>
      </label>
      <input
        id={`nfe-item-cfop-${itemIndex}`}
        type="text"
        aria-label="CFOP"
        autoComplete="off"
        value={cfopSearch ?? (selectedCfopAvailable ? selectedCfop : '')}
        onChange={(e) => {
          const value = e.target.value;
          const selectedOption = visibleCfopOptions.find((option) => option.value === value);

          if (value === '') {
            if (selectedCfop !== value) onMarkAdvancedChanged();
            if (hasCfopError && onClearFieldError) onClearFieldError();
            onUpdateFiscal('cfop', '');
            setCfopSearch('');
          } else if (selectedOption && !selectedOption.disabled) {
            if (selectedCfop !== selectedOption.value) onMarkAdvancedChanged();
            if (hasCfopError && onClearFieldError) onClearFieldError();
            onUpdateFiscal('cfop', selectedOption.value);
            setCfopSearch(null);
          } else {
            setCfopSearch(value);
          }
        }}
        onFocus={() => {
          if (cfopSearch === null) setCfopSearch(selectedCfopAvailable ? selectedCfop : '');
        }}
        onBlur={(event) => {
          const nextTarget = event.relatedTarget;
          const optionsList = event.currentTarget.parentElement?.querySelector('ul');
          if (nextTarget instanceof Node && optionsList?.contains(nextTarget)) return;
          onSaveAdvancedChanges();
          setTimeout(() => setCfopSearch(null), 200);
        }}
        placeholder="Buscar código ou descrição"
        className={`w-full px-2.5 py-1.5 text-xs font-bold rounded-none border-0 border-b-2 outline-none ${
          hasCfopError
            ? 'border-rose-500 bg-rose-50/50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100 focus:border-rose-600'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-blue-600 dark:focus:border-blue-500'
        }`}
      />
      {cfopSearch !== null && (
        <ul className="absolute z-50 w-full mt-1 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {visibleCfopOptions.map((cf) => (
            <li
              key={cf.value}
              role="option"
              aria-disabled={Boolean(cf.disabled)}
              aria-selected={selectedCfop === cf.value && !cf.disabled}
              aria-label={
                cf.disabled
                  ? `CFOP ${cf.value}: ${cf.label}. Indisponível: ${
                      cf.disabledReason || 'Este CFOP não foi aprovado para a operação atual.'
                    }`
                  : `CFOP ${cf.value}: ${cf.label}${
                      cf.reviewOnly
                        ? '. Editável para revisão; a emissão interestadual continua bloqueada até aprovação da matriz fiscal.'
                        : ''
                    }`
              }
              title={cf.disabledReason}
              aria-describedby={
                (cf.disabled || cf.reviewOnly) && activeCfopReason === cf.value
                  ? `nfe-cfop-diagnostic-${itemIndex}-${cf.value}`
                  : undefined
              }
              tabIndex={cf.disabled ? 0 : -1}
              onFocus={() => {
                if (cf.disabledReason) setActiveCfopReason(cf.value);
              }}
              onBlur={(event) => {
                const nextTarget = event.relatedTarget;
                if (nextTarget instanceof Node && event.currentTarget.parentElement?.contains(nextTarget))
                  return;
                setActiveCfopReason(null);
                setCfopSearch(null);
              }}
              onMouseEnter={() => {
                if (cf.disabledReason) setActiveCfopReason(cf.value);
              }}
              onMouseLeave={(event) => {
                if (document.activeElement !== event.currentTarget) setActiveCfopReason(null);
              }}
              onKeyDown={(event) => {
                if (cf.disabled && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault();
                }
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                if (!cf.disabled) {
                  if (selectedCfop !== cf.value) onMarkAdvancedChanged();
                  if (hasCfopError && onClearFieldError) onClearFieldError();
                  onUpdateFiscal('cfop', cf.value);
                  setCfopSearch(null);
                }
              }}
              className={`group px-3 py-2 text-xs cursor-pointer ${
                cf.disabled
                  ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-900/50'
                  : 'hover:bg-blue-50 dark:hover:bg-blue-900/30'
              }`}
            >
              <div className="font-bold">{cf.value}</div>
              <div className="text-slate-500 dark:text-slate-400">{cf.label}</div>
              {cf.disabledReason && activeCfopReason === cf.value && (
                <div
                  id={`nfe-cfop-diagnostic-${itemIndex}-${cf.value}`}
                  role="tooltip"
                  className="mt-2 max-w-[34rem] rounded-lg bg-slate-900 px-3 py-2 text-[10px] leading-4 text-white shadow-lg"
                >
                  <div className="mb-1 font-bold">
                    {cf.reviewOnly
                      ? `CFOP ${cf.value} selecionável para revisão`
                      : `CFOP ${cf.value} indisponível`}
                  </div>
                  {cf.diagnostic ? (
                    <>
                      <section className="mb-2">
                        <h5 className="font-semibold">
                          {cf.diagnostic.source === 'matrix'
                            ? 'Contexto fiscal considerado pela matriz'
                            : 'Contexto fiscal considerado pela regra de venda'}
                        </h5>
                        <ul className="mt-1 space-y-0.5">
                          {cf.diagnostic.context.map((entry, index) => (
                            <li key={`${entry.label}-${index}`}>
                              <span className="font-semibold">{entry.label}:</span> {entry.value}
                            </li>
                          ))}
                        </ul>
                      </section>
                      <section>
                        <h5 className="font-semibold">Conflitos encontrados</h5>
                        {cf.diagnostic.conflicts.length ? (
                          <ul className="mt-1 list-disc space-y-0.5 pl-4">
                            {cf.diagnostic.conflicts.map((conflict) => (
                              <li key={conflict}>{conflict}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1">Este CFOP não foi selecionado pela regra atual.</p>
                        )}
                      </section>
                      {cf.diagnostic.recommendedCfop && (
                        <p className="mt-2 font-semibold">
                          {cf.diagnostic.source === 'matrix'
                            ? `Para esta combinação, a matriz seleciona CFOP ${cf.diagnostic.recommendedCfop}.`
                            : `Para esta combinação, a regra fiscal seleciona CFOP ${cf.diagnostic.recommendedCfop}.`}
                        </p>
                      )}
                      {cf.diagnostic.recommendedCsosn && (
                        <p className="mt-1">
                          CSOSN recomendado pela matriz: {cf.diagnostic.recommendedCsosn}.
                        </p>
                      )}
                    </>
                  ) : (
                    cf.disabledReason
                  )}
                </div>
              )}
            </li>
          ))}
          {visibleCfopOptions.length === 0 && (
            <li className="px-3 py-2 text-xs text-slate-500">Nenhum CFOP encontrado.</li>
          )}
        </ul>
      )}
      {cfopContextMessage && (
        <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
          {cfopContextMessage}
        </p>
      )}
    </div>
  );
};
