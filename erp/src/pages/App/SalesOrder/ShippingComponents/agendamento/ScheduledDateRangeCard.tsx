import React from 'react';
import { CalendarRange, Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  getBottomBorderInputClasses,
  getCardContainerClasses,
  getCardFieldLabelClasses,
  getCardIconClasses,
  getCardTitleClasses,
} from './agendamentoSessionMemory';

interface ScheduledDateRangeCardProps {
  baseId: string;
  panelId: string;
  isScheduleReadOnly: boolean;
  isExpanded: boolean;
  onToggleOrSelect: () => void;
  isInvalid: boolean;
  isFilled: boolean;
  isValid: boolean;
  isRangeStartInvalid: boolean;
  isRangeEndInvalid: boolean;
  dateError?: string;
  startDateValue: string;
  endDateValue: string;
  onDateRangeChange: (field: 'date' | 'endDate', value: string) => void;
}

export const ScheduledDateRangeCard: React.FC<ScheduledDateRangeCardProps> = ({
  baseId,
  panelId,
  isScheduleReadOnly,
  isExpanded,
  onToggleOrSelect,
  isInvalid,
  isFilled,
  isValid,
  isRangeStartInvalid,
  isRangeEndInvalid,
  dateError,
  startDateValue,
  endDateValue,
  onDateRangeChange,
}) => (
  <div
    data-testid="card-container-custom-date-range"
    className={getCardContainerClasses(true, isInvalid, isFilled)}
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
        <CalendarRange
          className={`w-4 h-4 shrink-0 ${
            isInvalid ? 'text-red-600 dark:text-red-400' : getCardIconClasses(true, isFilled)
          }`}
        />
        <span
          className={`text-sm font-bold ${
            isInvalid ? 'text-red-600 dark:text-red-400' : getCardTitleClasses(true, isFilled)
          }`}
        >
          Selecione um período de data
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {isValid && (
          <Check
            data-testid="card-check-custom-date-range"
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
          />
        )}
        {isExpanded ? (
          <ChevronUp className={`w-4 h-4 ${getCardIconClasses(true, isValid)}`} />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 dark:text-slate-500" />
        )}
      </div>
    </button>

    {isExpanded && (
      <div
        id={panelId}
        className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-in"
      >
        <div>
          <label
            htmlFor={`${baseId}-range-start-date-input`}
            className={`block text-[11px] font-bold mb-1 ${getCardFieldLabelClasses(
              isRangeStartInvalid,
              isFilled
            )}`}
          >
            Data inicial
          </label>
          <input
            id={`${baseId}-range-start-date-input`}
            type="date"
            disabled={isScheduleReadOnly}
            placeholder="Selecione uma data"
            aria-invalid={isRangeStartInvalid}
            title={isRangeStartInvalid ? dateError : undefined}
            value={startDateValue}
            onChange={(e) => onDateRangeChange('date', e.target.value)}
            className={getBottomBorderInputClasses(isRangeStartInvalid, isFilled)}
          />
        </div>
        <div>
          <label
            htmlFor={`${baseId}-range-end-date-input`}
            className={`block text-[11px] font-bold mb-1 ${getCardFieldLabelClasses(
              isRangeEndInvalid,
              isFilled
            )}`}
          >
            Data final
          </label>
          <input
            id={`${baseId}-range-end-date-input`}
            type="date"
            disabled={isScheduleReadOnly}
            placeholder="Selecione uma data"
            aria-invalid={isRangeEndInvalid}
            title={isRangeEndInvalid ? dateError : undefined}
            value={endDateValue}
            onChange={(e) => onDateRangeChange('endDate', e.target.value)}
            className={getBottomBorderInputClasses(isRangeEndInvalid, isFilled)}
          />
        </div>
      </div>
    )}
  </div>
);
