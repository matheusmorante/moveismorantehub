import React, { useState, useRef, useEffect } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { bulkAttributeFormSchema } from '../../../../../../../../shared-utils/catalogFormSchemas';
import { saveAttributeValue } from '@/pages/utils/productService/variationService';
import {
  isDimensionCharacteristicName,
  isWeightCharacteristicName,
} from '@/pages/utils/technicalValuesService';
import { formatAttributeDecimalValue, limitAttributeIntegerInput, maskAttributeDecimalInput } from '../../../../../../../../shared-utils/attributeInputFormatting';
import type { DbAttributeValueItem } from '../VariationIdentificationTab';
import { matchesSearchText } from '@/pages/utils/textUtils';

interface VariationAttributeValueInputProps {
  readonly attributeId?: string;
  readonly attributeName?: string;
  readonly value: string;
  readonly registeredValues: readonly DbAttributeValueItem[];
  readonly onChange: (newValue: string) => void;
  readonly onValueRegistered?: (created: DbAttributeValueItem) => void;
  readonly dataType?: 'list' | 'integer' | 'decimal' | 'text' | 'boolean' | 'measure';
  readonly unit?: string;
}

export const VariationAttributeValueInput: React.FC<VariationAttributeValueInputProps> = ({
  attributeId,
  attributeName,
  value,
  registeredValues,
  onChange,
  onValueRegistered,
  dataType = 'list',
  unit,
}) => {
  const [isOpenSuggestions, setIsOpenSuggestions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const booleanRadioGroupName = React.useId();

  const trimmedValue = (value || '').trim();
  const form = useZodForm(bulkAttributeFormSchema, { name: attributeId || '', value: trimmedValue });

  // Verifica se o valor coincide com algum valor cadastrado para esta característica
  const isRegisteredValue = Boolean(
    trimmedValue &&
      registeredValues.some(
        (v) => v.value.trim().toLocaleLowerCase('pt-BR') === trimmedValue.toLocaleLowerCase('pt-BR')
      )
  );

  // Valor digitado mas ainda não existente no catálogo desta característica
  const isUnregisteredValue = Boolean(trimmedValue && attributeId && !isRegisteredValue);

  // Fechar sugestões ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpenSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRegisterNewValue = async () => {
    if (!attributeId || !trimmedValue || isSaving) return;
    await form.validateAndRun({ name: attributeId, value: trimmedValue }, async (validated) => {
      setIsSaving(true);
      try {
        const saved = await saveAttributeValue(validated.name, validated.value);
        onChange(saved.value);
        onValueRegistered?.(saved);
        setIsOpenSuggestions(false);
        toast.success(`Valor "${saved.value}" cadastrado com sucesso!`);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erro ao cadastrar valor';
        toast.error(message);
      } finally {
        setIsSaving(false);
      }
    }, (errors) => toast.error(Object.values(flattenFormErrors(errors))[0]));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (isUnregisteredValue) {
        void handleRegisterNewValue();
      } else {
        setIsOpenSuggestions(false);
      }
    } else if (e.key === 'Escape') {
      setIsOpenSuggestions(false);
    }
  };

  const suggestions = registeredValues.filter((option) => matchesSearchText(option.value, trimmedValue));

  const renderInput = () => {
    if (dataType === 'boolean') {
      const normalizedBooleanValue = trimmedValue
        .toLocaleLowerCase('pt-BR')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const selectedBooleanValue = [
        'sim',
        's',
        'yes',
        'true',
        '1',
      ].includes(normalizedBooleanValue)
        ? 'Sim'
        : ['nao', 'n', 'no', 'false', '0'].includes(normalizedBooleanValue)
          ? 'Não'
          : '';

      return (
        <fieldset className="m-0 flex min-h-[34px] items-center gap-5 border-0 p-0">
          <legend className="sr-only">{attributeName || 'Sim ou não'}</legend>
          {(['Sim', 'Não'] as const).map((option) => (
            <label
              key={option}
              className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <input
                type="radio"
                name={booleanRadioGroupName}
                value={option}
                checked={selectedBooleanValue === option}
                onChange={() => onChange(option)}
                className="h-4 w-4 accent-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
              />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
      );
    }

    if (dataType === 'integer' || dataType === 'decimal' || dataType === 'measure') {
      const isDecimal = dataType === 'decimal' || dataType === 'measure';
      const isWeight = isWeightCharacteristicName(attributeName || '');
      const isDimension =
        dataType === 'measure' || isDimensionCharacteristicName(attributeName || '');
      const decimalPlaces = isWeight ? 1 : 2;
      return (
        <div className="relative flex items-center">
          <input
            type={isDecimal ? 'text' : 'number'}
            inputMode="numeric"
            step={dataType === 'integer' ? '1' : isWeight ? '0.1' : '0.01'}
            placeholder={
              isDecimal && (isWeight || isDimension)
                ? ''
                : isDecimal
                  ? decimalPlaces === 1
                    ? '0,0'
                    : '0,00'
                  : /porta|gaveta/i.test(attributeName || '')
                    ? 'Insira a quantidade de portas'
                    : 'Insira um número inteiro'
            }
            value={isDecimal ? formatAttributeDecimalValue(value, decimalPlaces) : value}
            onChange={(e) => {
              if (isDecimal) {
                onChange(maskAttributeDecimalInput(e.target.value, decimalPlaces));
              } else {
                onChange(limitAttributeIntegerInput(attributeName || '', e.target.value));
              }
            }}
            className={`box-border h-[34px] w-full bg-transparent border-b-2 border-t-0 border-x-0 outline-none px-1 py-0 ${unit ? 'pr-8' : ''} text-xs font-bold transition-all border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:border-blue-500`}
          />
          {unit && (
            <span className="absolute right-1 text-slate-400 font-bold text-[10px] select-none">
              {unit}
            </span>
          )}
        </div>
      );
    }

    if (dataType === 'text') {
      return (
        <input
          type="text"
          placeholder={attributeName ? `Valor de ${attributeName}...` : 'Informe um valor...'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="box-border h-[34px] w-full bg-transparent border-b-2 border-t-0 border-x-0 outline-none px-1 py-0 text-xs font-bold transition-all border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:border-blue-500"
        />
      );
    }

    // dataType === 'list' (padrão antigo)
    return (
      <>
        <div className="relative flex items-center">
          <input
            type="text"
            placeholder={
              attributeName ? `Valor de ${attributeName}...` : 'Pesquise ou informe um valor...'
            }
            value={value}
            onFocus={() => setIsOpenSuggestions(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setIsOpenSuggestions(true);
            }}
            onKeyDown={handleKeyDown}
            className={`box-border h-[34px] w-full bg-transparent border-b-2 border-t-0 border-x-0 outline-none px-1 py-0 pr-8 text-xs font-bold transition-all ${
              isRegisteredValue
                ? 'border-emerald-500 dark:border-emerald-400 text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-300'
                : isUnregisteredValue
                  ? 'border-amber-400 dark:border-amber-500/80 text-slate-800 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:border-blue-600 dark:focus:border-blue-400'
            }`}
          />

          {isRegisteredValue && (
            <span
              className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-emerald-600 dark:text-emerald-400 pointer-events-none animate-in fade-in"
              title="Valor cadastrado e selecionado"
              data-testid="attribute-registered-check"
            >
              <i className="bi bi-check-lg text-base font-black" />
            </span>
          )}

          {isUnregisteredValue && (
            <button
              type="button"
              onClick={() => void handleRegisterNewValue()}
              disabled={isSaving}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white transition-all shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-50"
              title="Cadastrar este valor"
              aria-label="Cadastrar este valor"
              data-testid="attribute-register-button"
            >
              {isSaving ? (
                <i className="bi bi-arrow-repeat animate-spin text-xs" />
              ) : (
                <i className="bi bi-check-lg text-xs font-black" />
              )}
            </button>
          )}
        </div>

        {isUnregisteredValue && (
          <p
            className="text-[10px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-1 animate-in fade-in"
            data-testid="attribute-unregistered-notice"
          >
            <i className="bi bi-exclamation-circle text-[10px] shrink-0" />
            <span>Esse valor não está cadastrado. Deseja cadastrar?</span>
          </p>
        )}

        {isOpenSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900 animate-in fade-in">
            {suggestions.map((option) => (
              <button
                key={option.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(option.value);
                  setIsOpenSuggestions(false);
                }}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 dark:text-slate-200 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300 transition-colors flex items-center justify-between"
              >
                <span>{option.value}</span>
                {trimmedValue.toLocaleLowerCase('pt-BR') ===
                  option.value.toLocaleLowerCase('pt-BR') && (
                  <i className="bi bi-check-lg text-emerald-600 dark:text-emerald-400 text-xs font-black" />
                )}
              </button>
            ))}
          </div>
        )}
      </>
    );
  };

  return (
    <div ref={containerRef} className="relative flex-1 self-end space-y-1">
      {renderInput()}
    </div>
  );
};
