import React from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { isValidScheduleTime } from '../../../../../../../shared-utils/commercialOrderRules';
import {
  TimeScheduleMode,
  getBottomBorderInputClasses,
} from './agendamentoSessionMemory';
import { ScheduleModeToggle } from './ScheduleModeToggle';
import { ScheduledFixedPresetCards } from './scheduled-time-cards/ScheduledFixedPresetCard';
import {
  ScheduledCustomTimeCard,
  ScheduledCustomTimeRangeCard,
} from './scheduled-time-cards/ScheduledCustomTimeCards';

interface ScheduledTimeCardsSectionProps {
  baseId: string;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  isScheduleReadOnly: boolean;
  isRequired: boolean;
  effectiveTimeMode: TimeScheduleMode;
  timeError?: string;
  customTimeValue: string;
  customRangeStartTimeValue: string;
  customRangeEndTimeValue: string;
  onSelectTimeMode: (mode: NonNullable<TimeScheduleMode>) => void;
  onCustomTimeChange: (value: string) => void;
  onCustomTimeRangeChange: (field: 'startTime' | 'endTime', value: string) => void;
}

/** Seção recolhível de seleção de horário programado (turnos fixos, horário exato ou período). */
export const ScheduledTimeCardsSection = ({
  baseId,
  isExpanded,
  onToggleExpanded,
  isScheduleReadOnly,
  isRequired,
  effectiveTimeMode,
  timeError,
  customTimeValue,
  customRangeStartTimeValue,
  customRangeEndTimeValue,
  onSelectTimeMode,
  onCustomTimeChange,
  onCustomTimeRangeChange,
}: ScheduledTimeCardsSectionProps) => {
  const [isCustomTimeRangeExpanded, setIsCustomTimeRangeExpanded] = React.useState(
    effectiveTimeMode === 'custom_time_range'
  );
  const [lastFixedTimeMode, setLastFixedTimeMode] = React.useState<
    'morning' | 'afternoon' | 'full_day' | 'custom_time'
  >(
    effectiveTimeMode === 'morning' ||
      effectiveTimeMode === 'afternoon' ||
      effectiveTimeMode === 'full_day'
      ? effectiveTimeMode
      : 'custom_time'
  );
  const customTimePanelId = `${baseId}-custom-time-panel`;
  const customTimeRangePanelId = `${baseId}-custom-time-range-panel`;
  const isCustomTimeSelected = effectiveTimeMode === 'custom_time';

  React.useEffect(() => {
    setIsCustomTimeRangeExpanded(effectiveTimeMode === 'custom_time_range');
    if (
      effectiveTimeMode === 'morning' ||
      effectiveTimeMode === 'afternoon' ||
      effectiveTimeMode === 'full_day' ||
      effectiveTimeMode === 'custom_time'
    ) {
      setLastFixedTimeMode(effectiveTimeMode);
    }
  }, [effectiveTimeMode]);

  const isCustomTimeFilled = isValidScheduleTime(customTimeValue);
  const isCustomTimeRangeSelected = effectiveTimeMode === 'custom_time_range';
  const timeModeType = isCustomTimeRangeSelected ? 'period' : 'fixed';
  const isCustomRangeStartFilled = isValidScheduleTime(customRangeStartTimeValue);
  const isCustomRangeEndFilled = isValidScheduleTime(customRangeEndTimeValue);
  const isCustomTimeRangeFilled = isCustomRangeStartFilled && isCustomRangeEndFilled;
  const isCustomTimeInvalid = Boolean(
    timeError && (isCustomTimeSelected || (!effectiveTimeMode && !isCustomTimeRangeSelected))
  );
  const customTimeInputClassName =
    isCustomTimeSelected || isCustomTimeInvalid
      ? getBottomBorderInputClasses(isCustomTimeInvalid, isCustomTimeFilled)
      : 'w-full border-0 border-b-2 border-slate-300 rounded-none bg-transparent px-1 py-2 text-sm font-bold text-slate-500 outline-none shadow-none focus:border-slate-400 focus:ring-0 transition-colors [color-scheme:light] dark:border-slate-600 dark:text-slate-400 dark:focus:border-slate-500 dark:[color-scheme:dark]';
  const isCustomTimeRangeInvalid = Boolean(timeError && isCustomTimeRangeSelected);
  const isCustomTimeRangeStartInvalid = Boolean(
    timeError && isCustomTimeRangeSelected && !isCustomRangeStartFilled
  );
  const isCustomTimeRangeEndInvalid = Boolean(
    timeError &&
      isCustomTimeRangeSelected &&
      (!isCustomRangeEndFilled ||
        (isCustomRangeStartFilled && customRangeEndTimeValue <= customRangeStartTimeValue))
  );
  const isCustomTimeValid = isCustomTimeFilled && !isCustomTimeInvalid;
  const isCustomTimeRangeValid = Boolean(
    isCustomTimeRangeFilled &&
      customRangeEndTimeValue > customRangeStartTimeValue &&
      !isCustomTimeRangeStartInvalid &&
      !isCustomTimeRangeEndInvalid
  );
  const isTimeSummaryDefined =
    effectiveTimeMode === 'morning' ||
    effectiveTimeMode === 'afternoon' ||
    effectiveTimeMode === 'full_day' ||
    isCustomTimeValid ||
    isCustomTimeRangeValid;
  const selectionSummary =
    effectiveTimeMode === 'morning'
      ? 'De manhã · 09:00 às 12:00'
      : effectiveTimeMode === 'afternoon'
        ? 'À tarde · 13:00 às 18:00'
        : effectiveTimeMode === 'full_day'
          ? 'O dia todo · 09:00 às 18:00'
          : isCustomTimeValid
            ? customTimeValue
            : isCustomTimeRangeValid
              ? `${customRangeStartTimeValue} às ${customRangeEndTimeValue}`
              : '';

  return (
    <div className="flex flex-col gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`${baseId}-scheduled-time-content`}
          title={timeError || undefined}
          onClick={onToggleExpanded}
          className="flex min-h-10 min-w-[220px] flex-1 items-center justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <span
            className={`shrink-0 text-[13px] font-semibold ${
              timeError ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            Horário programado {isRequired && <span className="text-red-500">*</span>}
          </span>
          {!isExpanded &&
            (isTimeSummaryDefined ? (
              <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate">{selectionSummary}</span>
              </span>
            ) : (
              <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                Falta definir
              </span>
            ))}
        </button>
        {isExpanded && (
          <ScheduleModeToggle
            mode={timeModeType}
            specificLabel="Específico"
            ariaLabel="Tipo de horário programado"
            disabled={isScheduleReadOnly}
            onChange={(mode) => {
              if (mode === 'period' && !isCustomTimeRangeSelected) {
                onSelectTimeMode('custom_time_range');
              } else if (mode === 'fixed' && isCustomTimeRangeSelected) {
                onSelectTimeMode(lastFixedTimeMode);
              }
            }}
          />
        )}
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`${baseId}-scheduled-time-content`}
          aria-label={isExpanded ? 'Recolher horários programados' : 'Expandir horários programados'}
          title={timeError || undefined}
          onClick={onToggleExpanded}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {isExpanded && (
        <div
          id={`${baseId}-scheduled-time-content`}
          className="flex flex-col gap-4 animate-fade-in"
        >
          {!isCustomTimeRangeSelected && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              <ScheduledFixedPresetCards
                effectiveTimeMode={effectiveTimeMode}
                disabled={isScheduleReadOnly}
                onSelect={onSelectTimeMode}
              />
              <ScheduledCustomTimeCard
                baseId={baseId}
                panelId={customTimePanelId}
                isScheduleReadOnly={isScheduleReadOnly}
                isSelected={isCustomTimeSelected}
                isInvalid={isCustomTimeInvalid}
                isFilled={isCustomTimeFilled}
                isValid={isCustomTimeValid}
                value={customTimeValue}
                inputClassName={customTimeInputClassName}
                timeError={timeError}
                onSelect={() => onSelectTimeMode('custom_time')}
                onChange={onCustomTimeChange}
              />
            </div>
          )}

          {isCustomTimeRangeSelected && (
            <ScheduledCustomTimeRangeCard
              baseId={baseId}
              panelId={customTimeRangePanelId}
              isScheduleReadOnly={isScheduleReadOnly}
              isSelected={isCustomTimeRangeSelected}
              isExpanded={isCustomTimeRangeExpanded}
              isInvalid={isCustomTimeRangeInvalid}
              isFilled={isCustomTimeRangeFilled}
              isValid={isCustomTimeRangeValid}
              isStartInvalid={isCustomTimeRangeStartInvalid}
              isEndInvalid={isCustomTimeRangeEndInvalid}
              startTimeValue={customRangeStartTimeValue}
              endTimeValue={customRangeEndTimeValue}
              timeError={timeError}
              onToggleOrSelect={() => {
                if (isCustomTimeRangeSelected) {
                  setIsCustomTimeRangeExpanded((expanded) => !expanded);
                  return;
                }
                onSelectTimeMode('custom_time_range');
                setIsCustomTimeRangeExpanded(true);
              }}
              onRangeChange={onCustomTimeRangeChange}
            />
          )}
        </div>
      )}
    </div>
  );
};
