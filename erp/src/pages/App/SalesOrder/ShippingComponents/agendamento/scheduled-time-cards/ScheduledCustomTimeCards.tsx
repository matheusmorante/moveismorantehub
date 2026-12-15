import { Check, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import {
  type TimeScheduleMode,
  getBottomBorderInputClasses,
  getCardContainerClasses,
  getCardFieldLabelClasses,
  getCardIconClasses,
  getCardTitleClasses,
} from '../agendamentoSessionMemory';

interface ScheduledCustomTimeCardProps {
  baseId: string;
  panelId: string;
  isScheduleReadOnly: boolean;
  isSelected: boolean;
  isInvalid: boolean;
  isFilled: boolean;
  isValid: boolean;
  value: string;
  inputClassName: string;
  timeError?: string;
  onSelect: () => void;
  onChange: (value: string) => void;
}

/** Card para seleção de um horário específico digitado manualmente. */
export function ScheduledCustomTimeCard({
  baseId,
  panelId,
  isScheduleReadOnly,
  isSelected,
  isInvalid,
  isFilled,
  isValid,
  value,
  inputClassName,
  timeError,
  onSelect,
  onChange,
}: ScheduledCustomTimeCardProps) {
  return (
    <div
      data-testid="card-container-custom-time"
      onClick={() => {
        if (!isScheduleReadOnly && !isSelected) onSelect();
      }}
      className={`min-w-0 cursor-pointer ${getCardContainerClasses(isSelected, isInvalid, isFilled)}`}
    >
      <button
        type="button"
        disabled={isScheduleReadOnly}
        aria-pressed={isSelected}
        className="w-full flex items-center justify-center px-4 py-1 text-center"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Clock
            className={`w-4 h-4 shrink-0 ${
              isInvalid
                ? 'text-red-600 dark:text-red-400'
                : getCardIconClasses(isSelected, isFilled)
            }`}
          />
          <span
            className={`whitespace-nowrap text-sm font-bold ${
              isInvalid
                ? 'text-red-600 dark:text-red-400'
                : getCardTitleClasses(isSelected, isFilled)
            }`}
          >
            Selecionar horário
          </span>
        </div>
      </button>

      <div id={panelId} className="flex justify-center px-4 pb-2 pt-0 animate-fade-in">
        <div className="relative w-fit max-w-full">
          <input
            id={`${baseId}-custom-time-input`}
            type="time"
            disabled={isScheduleReadOnly}
            placeholder="HH:mm"
            aria-label="Horário desejado"
            aria-invalid={isInvalid}
            title={isInvalid ? timeError : undefined}
            value={value}
            onChange={(e) => {
              if (!isSelected) onSelect();
              onChange(e.target.value);
            }}
            className={`${inputClassName} !w-[145px] max-w-full`}
          />
          {isSelected && isValid && (
            <Check
              data-testid="card-check-custom-time"
              aria-hidden="true"
              className="pointer-events-none absolute right-7 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-400"
            />
          )}
        </div>
      </div>
    </div>
  );
}

interface ScheduledCustomTimeRangeCardProps {
  baseId: string;
  panelId: string;
  isScheduleReadOnly: boolean;
  isSelected: boolean;
  isExpanded: boolean;
  isInvalid: boolean;
  isFilled: boolean;
  isValid: boolean;
  isStartInvalid: boolean;
  isEndInvalid: boolean;
  startTimeValue: string;
  endTimeValue: string;
  timeError?: string;
  onToggleOrSelect: () => void;
  onRangeChange: (field: 'startTime' | 'endTime', value: string) => void;
  onSelectMode?: (mode: NonNullable<TimeScheduleMode>) => void;
}

/** Card expansível para definição de faixa horária (horário inicial e final). */
export function ScheduledCustomTimeRangeCard({
  baseId,
  panelId,
  isScheduleReadOnly,
  isSelected,
  isExpanded,
  isInvalid,
  isFilled,
  isValid,
  isStartInvalid,
  isEndInvalid,
  startTimeValue,
  endTimeValue,
  timeError,
  onToggleOrSelect,
  onRangeChange,
}: ScheduledCustomTimeRangeCardProps) {
  return (
    <div
      data-testid="card-container-custom-time-range"
      className={getCardContainerClasses(isSelected, isInvalid, isFilled)}
    >
      <button
        type="button"
        disabled={isScheduleReadOnly}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={onToggleOrSelect}
        className="w-full flex items-center justify-between px-4 py-3.5 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Clock
            className={`w-4 h-4 shrink-0 ${
              isInvalid
                ? 'text-red-600 dark:text-red-400'
                : getCardIconClasses(isSelected, isFilled)
            }`}
          />
          <span
            className={`text-sm font-bold ${
              isInvalid
                ? 'text-red-600 dark:text-red-400'
                : getCardTitleClasses(isSelected, isFilled)
            }`}
          >
            Selecione um período de horário
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isValid && (
            <Check
              data-testid="card-check-custom-time-range"
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            />
          )}
          {isExpanded ? (
            <ChevronUp className={`w-4 h-4 ${getCardIconClasses(isSelected, isValid)}`} />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          )}
        </div>
      </button>

      {isSelected && isExpanded && (
        <div
          id={panelId}
          className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-in"
        >
          <div>
            <label
              htmlFor={`${baseId}-range-start-time-input`}
              className={`block text-[11px] font-bold mb-1 ${getCardFieldLabelClasses(
                isStartInvalid,
                isFilled
              )}`}
            >
              Horário inicial
            </label>
            <input
              id={`${baseId}-range-start-time-input`}
              type="time"
              disabled={isScheduleReadOnly}
              placeholder="HH:mm"
              aria-invalid={isStartInvalid}
              title={isStartInvalid ? timeError : undefined}
              value={startTimeValue}
              onChange={(e) => onRangeChange('startTime', e.target.value)}
              className={getBottomBorderInputClasses(isStartInvalid, isFilled)}
            />
          </div>
          <div>
            <label
              htmlFor={`${baseId}-range-end-time-input`}
              className={`block text-[11px] font-bold mb-1 ${getCardFieldLabelClasses(
                isEndInvalid,
                isFilled
              )}`}
            >
              Horário final
            </label>
            <input
              id={`${baseId}-range-end-time-input`}
              type="time"
              disabled={isScheduleReadOnly}
              placeholder="HH:mm"
              aria-invalid={isEndInvalid}
              title={isEndInvalid ? timeError : undefined}
              value={endTimeValue}
              onChange={(e) => onRangeChange('endTime', e.target.value)}
              className={getBottomBorderInputClasses(isEndInvalid, isFilled)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
