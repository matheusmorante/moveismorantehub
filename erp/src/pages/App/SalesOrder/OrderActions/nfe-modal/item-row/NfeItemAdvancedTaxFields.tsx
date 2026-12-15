import React from 'react';
import { CEST_OPTIONS, CSOSN_OPTIONS, ORIGEM_OPTIONS } from '@/pages/utils/nfe/fiscalConstants';
import type { NfeItemCfopOption } from '../domain/itemFiscalCfopOptions';
import type { NfeItemFiscal, NfeItemWithFiscal } from '../NfeItemsSection';
import { NfeItemCfopAutocomplete } from './NfeItemCfopAutocomplete';

interface NfeItemAdvancedTaxFieldsProps {
  item: NfeItemWithFiscal;
  itemIndex: number;
  cfopOptions: readonly NfeItemCfopOption[];
  cfopContextMessage?: string;
  hasCfopError: boolean;
  hasCstError: boolean;
  hasOrigemError: boolean;
  onUpdateFiscal: (field: keyof NfeItemFiscal, value: string) => void;
  onClearFieldError?: () => void;
  onMarkAdvancedChanged: () => void;
  onSaveAdvancedChanges: () => void;
}

const UNDERLINE_FIELD_DEFAULT =
  'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-blue-600 dark:focus:border-blue-500';
const UNDERLINE_FIELD_ERROR =
  'border-rose-500 bg-rose-50/50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100 focus:border-rose-600';

/** Painel expansível com CFOP, CSOSN, Origem e CEST do item da NF-e. */
export const NfeItemAdvancedTaxFields: React.FC<NfeItemAdvancedTaxFieldsProps> = ({
  item,
  itemIndex,
  cfopOptions,
  cfopContextMessage,
  hasCfopError,
  hasCstError,
  hasOrigemError,
  onUpdateFiscal,
  onClearFieldError,
  onMarkAdvancedChanged,
  onSaveAdvancedChanges,
}) => {
  return (
    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 animate-in fade-in duration-150">
      <NfeItemCfopAutocomplete
        itemIndex={itemIndex}
        selectedCfop={item.fiscal?.cfop || ''}
        hasCfopError={hasCfopError}
        cfopOptions={cfopOptions}
        cfopContextMessage={cfopContextMessage}
        onUpdateFiscal={onUpdateFiscal}
        onClearFieldError={onClearFieldError}
        onMarkAdvancedChanged={onMarkAdvancedChanged}
        onSaveAdvancedChanges={onSaveAdvancedChanges}
      />

      <div>
        <label
          htmlFor={`nfe-item-csosn-${itemIndex}`}
          className={`text-[10px] font-black uppercase tracking-wider block mb-1 ${
            hasCstError ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-400'
          }`}
        >
          CSOSN{' '}
          <span aria-hidden="true" className="text-rose-600">
            *
          </span>
        </label>
        <select
          id={`nfe-item-csosn-${itemIndex}`}
          aria-label="CSOSN"
          value={item.fiscal?.cst || '103'}
          onBlur={onSaveAdvancedChanges}
          onChange={(e) => {
            onMarkAdvancedChanged();
            if (hasCstError && onClearFieldError) onClearFieldError();
            onUpdateFiscal('cst', e.target.value);
          }}
          className={`w-full px-2.5 py-1.5 text-xs font-bold rounded-none border-0 border-b-2 outline-none ${
            hasCstError ? UNDERLINE_FIELD_ERROR : UNDERLINE_FIELD_DEFAULT
          }`}
        >
          {CSOSN_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
          O CSOSN padrão é 103.
        </p>
      </div>

      <div>
        <label
          htmlFor={`nfe-item-origem-${itemIndex}`}
          className={`text-[10px] font-black uppercase tracking-wider block mb-1 ${
            hasOrigemError ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-400'
          }`}
        >
          Origem{' '}
          <span aria-hidden="true" className="text-rose-600">
            *
          </span>
        </label>
        <select
          id={`nfe-item-origem-${itemIndex}`}
          aria-label="Origem fiscal"
          value={item.fiscal?.origem || ''}
          onBlur={onSaveAdvancedChanges}
          onChange={(e) => {
            onMarkAdvancedChanged();
            if (hasOrigemError && onClearFieldError) onClearFieldError();
            onUpdateFiscal('origem', e.target.value);
          }}
          className={`w-full px-2.5 py-1.5 text-xs font-bold rounded-none border-0 border-b-2 outline-none ${
            hasOrigemError ? UNDERLINE_FIELD_ERROR : UNDERLINE_FIELD_DEFAULT
          }`}
        >
          <option value="">Selecione a origem</option>
          {ORIGEM_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`nfe-item-cest-${itemIndex}`}
          className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1"
        >
          CEST
        </label>
        <select
          id={`nfe-item-cest-${itemIndex}`}
          aria-label="CEST"
          value={item.fiscal?.cest || ''}
          onBlur={onSaveAdvancedChanges}
          onChange={(e) => {
            onMarkAdvancedChanged();
            onUpdateFiscal('cest', e.target.value);
          }}
          className={`w-full px-2.5 py-1.5 text-xs font-bold rounded-none border-0 border-b-2 outline-none ${UNDERLINE_FIELD_DEFAULT}`}
        >
          {CEST_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
