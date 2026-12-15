import React, { useRef, useState } from 'react';
import { formatCurrency } from '@/pages/utils/shared/formatters';
import {
  composeServiceFiscalValues,
  type FiscalProductItem,
} from '@/pages/utils/nfe/serviceFiscalComposition';
import { UnregisteredProductIndicator } from '@/pages/App/SalesOrder/components/form/UnregisteredProductIndicator';
import type { NfeItemCfopOption } from './domain/itemFiscalCfopOptions';
import { NcmSelect } from './NcmSelect';
import type { NfeItemFiscal, NfeItemWithFiscal } from './NfeItemsSection';
import { NfeItemAdvancedTaxFields } from './item-row/NfeItemAdvancedTaxFields';

interface Props {
  item: NfeItemWithFiscal;
  itemIndex: number;
  cfopOptions?: readonly NfeItemCfopOption[];
  cfopContextMessage?: string;
  expandCfopByDefault?: boolean;
  fieldError?: { field: 'ncm' | 'cfop' | 'cst' | 'origem'; message: string } | null;
  onUpdateFiscal: (field: keyof NfeItemFiscal, value: string) => void;
  fiscalComposition?: FiscalProductItem;
  onUpdateFiscalBlur?: () => void;
  onClearFieldError?: () => void;
}

/** Linha individual de item no modal de NF-e, exibindo NCM e campos tributários avançados. */
export const NfeItemRow: React.FC<Props> = ({
  item,
  itemIndex,
  cfopOptions = [],
  cfopContextMessage,
  expandCfopByDefault = false,
  fieldError,
  onUpdateFiscal,
  fiscalComposition,
  onClearFieldError,
  onUpdateFiscalBlur,
}) => {
  const [isExpanded, setIsExpanded] = useState(expandCfopByDefault);
  const advancedChanged = useRef(false);

  const saveAdvancedChanges = () => {
    if (!advancedChanged.current) return;
    advancedChanged.current = false;
    onUpdateFiscalBlur?.();
  };

  const values = fiscalComposition || composeServiceFiscalValues([item], '55').products[0];
  const quantity = Number(item.quantity) || 1;
  const itemTotal = (values.vProdCents - values.vDescCents) / 100;
  const fiscalUnitValue = values.vProdCents / 100 / quantity;
  const formattedFiscalUnitValue = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 10,
  }).format(fiscalUnitValue);
  const cleanNcm = (item.fiscal?.ncm || '').replace(/\D/g, '');
  const isNcmValid = cleanNcm.length === 8;

  const hasNcmError = fieldError?.field === 'ncm';
  const hasCfopError = fieldError?.field === 'cfop';
  const hasCstError = fieldError?.field === 'cst';
  const hasOrigemError = fieldError?.field === 'origem';

  React.useEffect(() => {
    if (hasCfopError || hasCstError || hasOrigemError) {
      setIsExpanded(true);
    }
  }, [hasCfopError, hasCstError, hasOrigemError]);

  React.useEffect(() => {
    if (expandCfopByDefault) setIsExpanded(true);
  }, [expandCfopByDefault]);

  React.useEffect(() => {
    if (!item.fiscal?.cst) {
      onUpdateFiscal('cst', '103');
    }
  }, [item.fiscal?.cst, onUpdateFiscal]);

  return (
    <div
      className={`p-3 rounded-2xl border transition-all ${
        item.isUnregistered
          ? 'bg-amber-50/40 dark:bg-amber-950/10 border-amber-200/80 dark:border-amber-900/40'
          : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                {item.description || 'Produto sem descrição'}
              </p>
              {item.isUnregistered ? (
                <UnregisteredProductIndicator />
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60">
                  <i className="bi bi-check-circle-fill text-[10px]" />
                  Cadastrado no ERP
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Qtd:{' '}
              <span className="font-bold text-slate-600 dark:text-slate-300">
                {item.quantity} UN
              </span>{' '}
              • Preço comercial un.:{' '}
              <span className="font-bold text-slate-600 dark:text-slate-300">
                {formatCurrency(item.unitPrice || 0)}
              </span>{' '}
              • Unitário fiscal:{' '}
              <span className="font-bold text-slate-600 dark:text-slate-300">
                {formattedFiscalUnitValue}
              </span>{' '}
              • Total fiscal:{' '}
              <span className="font-black text-slate-700 dark:text-slate-200">
                {formatCurrency(itemTotal)}
              </span>
            </p>
            {values.vOutroCents > 0 && (
              <p className="mt-1 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                Outras despesas acessórias (serviços rateados):{' '}
                {formatCurrency(values.vOutroCents / 100)}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <div className="flex flex-col items-stretch gap-1.5 min-w-[190px] sm:min-w-[220px]">
            <label
              htmlFor={`nfe-item-ncm-${itemIndex}`}
              className={`text-[10px] font-black uppercase tracking-wider shrink-0 ${
                hasNcmError ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
              }`}
            >
              NCM{' '}
              <span aria-hidden="true" className="text-rose-600">
                *
              </span>
            </label>
            <span
              className={`text-[10px] ${
                hasNcmError
                  ? 'text-rose-600 font-bold dark:text-rose-400'
                  : isNcmValid
                    ? 'text-emerald-600'
                    : 'text-rose-600'
              }`}
            >
              {isNcmValid ? '8 dígitos' : 'Informe 8 dígitos'}
            </span>
            <NcmSelect
              id={`nfe-item-ncm-${itemIndex}`}
              hasError={hasNcmError}
              value={item.fiscal?.ncm || ''}
              description={item.fiscal?.ncmDescription}
              onBlur={onUpdateFiscalBlur}
              onChange={(val, desc) => {
                if (hasNcmError && onClearFieldError) onClearFieldError();
                onUpdateFiscal('ncm', val);
                onUpdateFiscal('ncmDescription', desc || '');
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
              isExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
            title="Ver / editar CFOP, CSOSN, Origem e CEST"
          >
            <i className="bi bi-chevron-down text-xs" />
          </button>
        </div>
      </div>

      {isExpanded && (
        <NfeItemAdvancedTaxFields
          item={item}
          itemIndex={itemIndex}
          cfopOptions={cfopOptions}
          cfopContextMessage={cfopContextMessage}
          hasCfopError={hasCfopError}
          hasCstError={hasCstError}
          hasOrigemError={hasOrigemError}
          onUpdateFiscal={onUpdateFiscal}
          onClearFieldError={onClearFieldError}
          onMarkAdvancedChanged={() => {
            advancedChanged.current = true;
          }}
          onSaveAdvancedChanges={saveAdvancedChanges}
        />
      )}
    </div>
  );
};
