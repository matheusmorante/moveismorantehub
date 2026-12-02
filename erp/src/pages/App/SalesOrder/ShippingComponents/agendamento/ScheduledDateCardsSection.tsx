import React from 'react';
import {
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  getSaoPauloDayInfo,
  isValidScheduleDate,
} from '../../../../../../../shared-utils/commercialOrderRules';
import {
  DateScheduleMode,
  getBottomBorderInputClasses,
  getCardContainerClasses,
  getCardFieldLabelClasses,
  getCardIconClasses,
  getCardTitleClasses,
} from './agendamentoSessionMemory';
import { ScheduleModeToggle } from './ScheduleModeToggle';
import {
  ScheduledDateMonthRail,
  type ScheduledDateOption,
} from './ScheduledDateMonthRail';

const capitalizeDateLabel = (value: string): string =>
  value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1);

const getWeekdayLabel = (weekday: string): string =>
  capitalizeDateLabel(weekday.replace(/-feira$/, ''));

interface ScheduledDateCardsSectionProps {
  baseId: string;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  isScheduleReadOnly: boolean;
  isRequired: boolean;
  effectiveDateMode: DateScheduleMode;
  dateError?: string;
  customDateValue: string;
  customRangeStartDateValue: string;
  customRangeEndDateValue: string;
  onSelectDateMode: (mode: NonNullable<DateScheduleMode>) => void;
  onCustomDateChange: (value: string) => void;
  onCustomDateRangeChange: (field: 'date' | 'endDate', value: string) => void;
}

export const ScheduledDateCardsSection = ({
  baseId,
  isExpanded,
  onToggleExpanded,
  isScheduleReadOnly,
  isRequired,
  effectiveDateMode,
  dateError,
  customDateValue,
  customRangeStartDateValue,
  customRangeEndDateValue,
  onSelectDateMode,
  onCustomDateChange,
  onCustomDateRangeChange,
}: ScheduledDateCardsSectionProps) => {
  const [isCustomDateRangeExpanded, setIsCustomDateRangeExpanded] = React.useState(
    effectiveDateMode === 'custom_date_range'
  );
  const [lastFixedDateMode, setLastFixedDateMode] = React.useState<
    Exclude<NonNullable<DateScheduleMode>, 'custom_date_range'>
  >(
    effectiveDateMode && effectiveDateMode !== 'custom_date_range'
      ? effectiveDateMode
      : 'custom_date'
  );
  const scheduleReferenceDate = new Date();
  const todayInfo = getSaoPauloDayInfo(0, scheduleReferenceDate);
  const tomorrowInfo = getSaoPauloDayInfo(1, scheduleReferenceDate);
  const upcomingDateOptions = Array.from({ length: 7 }, (_, index) => {
    const offset = index + 1;
    const dayInfo = getSaoPauloDayInfo(offset, scheduleReferenceDate);
    if (dayInfo.weekday === 'domingo') return null;

    return {
      ...dayInfo,
      offset,
      label: offset === 1 ? 'Amanhã' : getWeekdayLabel(dayInfo.weekday),
    };
  }).filter((option) => option !== null);
  const quickDateOptions: ScheduledDateOption[] = [
    {
      isoDate: todayInfo.isoDate,
      formattedDate: todayInfo.formattedDate,
      weekday: todayInfo.weekday,
      label: 'Hoje',
      kind: 'today',
    },
    ...upcomingDateOptions.map((option) => ({
      isoDate: option.isoDate,
      formattedDate: option.formattedDate,
      weekday: option.weekday,
      label: option.label,
      kind: option.offset === 1 ? 'tomorrow' as const : 'weekday' as const,
    })),
  ];
  const selectedWeekdayOption = upcomingDateOptions.find(
    (option) =>
      (effectiveDateMode === 'tomorrow' && option.offset === 1) ||
      (effectiveDateMode === 'custom_date' && option.isoDate === customDateValue)
  );
  const customDatePanelId = `${baseId}-custom-date-panel`;
  const customDateRangePanelId = `${baseId}-custom-date-range-panel`;

  const isCustomDateSelected = effectiveDateMode === 'custom_date';
  const isCustomDateFilled = isValidScheduleDate(customDateValue);
  const isCustomDateCardSelected = isCustomDateSelected && !selectedWeekdayOption;
  const selectedQuickDate =
    effectiveDateMode === 'today'
      ? todayInfo.isoDate
      : effectiveDateMode === 'tomorrow'
        ? tomorrowInfo.isoDate
        : isCustomDateSelected
          ? customDateValue
          : '';
  const selectedFixedDateLabel =
    effectiveDateMode === 'today'
      ? todayInfo.formattedDate
      : effectiveDateMode === 'tomorrow'
        ? tomorrowInfo.formattedDate
        : isCustomDateSelected && isCustomDateFilled
          ? customDateValue.split('-').reverse().join('/')
          : '';
  React.useEffect(() => {
    setIsCustomDateRangeExpanded(effectiveDateMode === 'custom_date_range');
    if (effectiveDateMode && effectiveDateMode !== 'custom_date_range') {
      setLastFixedDateMode(effectiveDateMode);
    }
  }, [effectiveDateMode]);

  const isCustomDateRangeSelected = effectiveDateMode === 'custom_date_range';
  const dateModeType = isCustomDateRangeSelected ? 'period' : 'fixed';
  const isCustomRangeStartFilled = isValidScheduleDate(customRangeStartDateValue);
  const isCustomRangeEndFilled = isValidScheduleDate(customRangeEndDateValue);
  const isCustomDateRangeFilled = isCustomRangeStartFilled && isCustomRangeEndFilled;
  const isCustomDateInvalid = Boolean(
    dateError && (isCustomDateSelected || (!effectiveDateMode && !isCustomDateRangeSelected))
  );
  const isCustomDateRangeInvalid = Boolean(dateError && isCustomDateRangeSelected);
  const isCustomRangeStartInvalid = Boolean(
    dateError && isCustomDateRangeSelected && !isCustomRangeStartFilled
  );
  const isCustomRangeEndInvalid = Boolean(
    dateError &&
      isCustomDateRangeSelected &&
      (!isCustomRangeEndFilled ||
        (isCustomRangeStartFilled && customRangeEndDateValue < customRangeStartDateValue))
  );
  const isCustomDateRangeValid = Boolean(
    isCustomDateRangeFilled &&
      customRangeEndDateValue >= customRangeStartDateValue &&
      !isCustomRangeStartInvalid &&
      !isCustomRangeEndInvalid
  );
  const isDateSummaryDefined =
    effectiveDateMode === 'today' ||
    effectiveDateMode === 'tomorrow' ||
    (isCustomDateSelected && isCustomDateFilled && !isCustomDateInvalid) ||
    isCustomDateRangeValid;
  const selectionSummary =
    effectiveDateMode === 'today'
      ? `Hoje · ${todayInfo.formattedDate}`
      : effectiveDateMode === 'tomorrow'
        ? `Amanhã · ${tomorrowInfo.formattedDate}`
        : selectedWeekdayOption
          ? `${selectedWeekdayOption.label} · ${selectedWeekdayOption.formattedDate}`
          : isCustomDateSelected && isCustomDateFilled
            ? customDateValue.split('-').reverse().join('/')
            : isCustomDateRangeValid
              ? `${customRangeStartDateValue.split('-').reverse().join('/')} a ${customRangeEndDateValue.split('-').reverse().join('/')}`
              : '';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`${baseId}-scheduled-date-content`}
          title={dateError || undefined}
          onClick={onToggleExpanded}
          className="flex min-h-10 min-w-[220px] flex-1 items-center justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <span
            className={`shrink-0 text-[13px] font-semibold ${
              dateError ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            Data programada {isRequired && <span className="text-red-500">*</span>}
          </span>
          {!isExpanded && (
            isDateSummaryDefined ? (
              <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate">{selectionSummary}</span>
              </span>
            ) : (
              <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                Falta definir
              </span>
            )
          )}
        </button>
        {isExpanded && (
          <ScheduleModeToggle
            mode={dateModeType}
            specificLabel="Específico"
            ariaLabel="Tipo de data programada"
            disabled={isScheduleReadOnly}
            onChange={(mode) => {
              if (mode === 'period' && !isCustomDateRangeSelected) {
                onSelectDateMode('custom_date_range');
              } else if (mode === 'fixed' && isCustomDateRangeSelected) {
                onSelectDateMode(lastFixedDateMode);
              }
            }}
          />
        )}
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`${baseId}-scheduled-date-content`}
          aria-label={isExpanded ? 'Recolher datas programadas' : 'Expandir datas programadas'}
          title={dateError || undefined}
          onClick={onToggleExpanded}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          {isExpanded ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>
      </div>

      {isExpanded && <div id={`${baseId}-scheduled-date-content`} className="flex flex-col gap-4 animate-fade-in">
      {!isCustomDateRangeSelected && (
      <>
      <div className="flex flex-col gap-4">
        <ScheduledDateMonthRail
          options={quickDateOptions}
          selectedDate={selectedQuickDate}
          disabled={isScheduleReadOnly}
          dateError={dateError}
          onSelectDate={(option) => {
            if (option.kind === 'today') onSelectDateMode('today');
            else if (option.kind === 'tomorrow') onSelectDateMode('tomorrow');
            else onCustomDateChange(option.isoDate);
          }}
        />

        <div
          id={customDatePanelId}
          data-testid="card-container-custom-date"
          onClick={() => {
            if (!isScheduleReadOnly && !isCustomDateSelected) {
              onSelectDateMode('custom_date');
            }
          }}
          className={
            'relative flex min-h-11 w-full items-center justify-center overflow-hidden rounded-xl border transition-colors focus-within:ring-2 focus-within:ring-blue-500 ' +
            (isCustomDateInvalid
              ? 'border-red-500 bg-red-50/60 dark:border-red-400 dark:bg-red-950/30'
              : isCustomDateCardSelected
                ? isCustomDateFilled
                  ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40'
                  : 'border-amber-500 bg-amber-50/70 dark:border-amber-400 dark:bg-amber-950/30'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600')
          }
        >
          <div
            className={
              'pointer-events-none flex items-center gap-2 px-4 text-sm font-semibold ' +
              (isCustomDateInvalid
                ? 'text-red-700 dark:text-red-300'
                : isCustomDateCardSelected
                  ? isCustomDateFilled
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'text-amber-700 dark:text-amber-300'
                  : 'text-slate-700 dark:text-slate-200')
            }
          >
            <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Selecionar outra data</span>
            {isCustomDateCardSelected && (
              <Check
                data-testid="card-check-custom-date"
                aria-hidden="true"
                className={
                  'h-4 w-4 shrink-0 ' +
                  (isCustomDateFilled
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-amber-600 dark:text-amber-400')
                }
              />
            )}
          </div>
          <input
            id={baseId + '-custom-date-input'}
            type="date"
            disabled={isScheduleReadOnly}
            placeholder="Selecione uma data"
            aria-label="Data desejada"
            aria-invalid={isCustomDateInvalid}
            title={isCustomDateInvalid ? dateError : undefined}
            value={customDateValue}
            onChange={(event) => {
              if (!isCustomDateSelected) onSelectDateMode('custom_date');
              onCustomDateChange(event.target.value);
            }}
            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {selectedFixedDateLabel && (
          <div
            aria-live="polite"
            className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
          >
            <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Data selecionada:</span>
            <strong className="font-semibold text-slate-800 dark:text-slate-100">
              {selectedFixedDateLabel}
            </strong>
          </div>
        )}
      </div>
      </>
      )}

      {isCustomDateRangeSelected && <div
        data-testid="card-container-custom-date-range"
        className={getCardContainerClasses(
          isCustomDateRangeSelected,
          isCustomDateRangeInvalid,
          isCustomDateRangeFilled
        )}
      >
        <button
          type="button"
          disabled={isScheduleReadOnly}
          aria-expanded={isCustomDateRangeExpanded}
          aria-controls={customDateRangePanelId}
          onClick={() => {
            if (isCustomDateRangeSelected) {
              setIsCustomDateRangeExpanded((expanded) => !expanded);
              return;
            }
            onSelectDateMode('custom_date_range');
            setIsCustomDateRangeExpanded(true);
          }}
          className="w-full flex items-center justify-between px-4 py-3.5 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <CalendarRange
              className={`w-4 h-4 shrink-0 ${isCustomDateRangeInvalid ? 'text-red-600 dark:text-red-400' : getCardIconClasses(
                isCustomDateRangeSelected,
                isCustomDateRangeFilled
              )}`}
            />
            <span
              className={`text-sm font-bold ${isCustomDateRangeInvalid ? 'text-red-600 dark:text-red-400' : getCardTitleClasses(
                isCustomDateRangeSelected,
                isCustomDateRangeFilled
              )}`}
            >
              Selecione um período de data
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isCustomDateRangeValid && (
                <Check
                  data-testid="card-check-custom-date-range"
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                />
            )}
            {isCustomDateRangeExpanded ? (
              <ChevronUp
                  className={`w-4 h-4 ${getCardIconClasses(isCustomDateRangeSelected, isCustomDateRangeValid)}`}
                />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            )}
          </div>
        </button>

        {isCustomDateRangeSelected && isCustomDateRangeExpanded && (
          <div
            id={customDateRangePanelId}
            className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-in"
          >
            <div>
              <label
                htmlFor={`${baseId}-range-start-date-input`}
                className={`block text-[11px] font-bold mb-1 ${getCardFieldLabelClasses(
                  isCustomRangeStartInvalid,
                  isCustomDateRangeFilled
                )}`}
              >
                Data inicial
              </label>
              <input
                id={`${baseId}-range-start-date-input`}
                type="date"
                disabled={isScheduleReadOnly}
                placeholder="Selecione uma data"
                aria-invalid={isCustomRangeStartInvalid}
                title={isCustomRangeStartInvalid ? dateError : undefined}
                value={customRangeStartDateValue}
                onChange={(e) => onCustomDateRangeChange('date', e.target.value)}
                className={getBottomBorderInputClasses(
                  isCustomRangeStartInvalid,
                  isCustomDateRangeFilled
                )}
              />
            </div>
            <div>
              <label
                htmlFor={`${baseId}-range-end-date-input`}
                className={`block text-[11px] font-bold mb-1 ${getCardFieldLabelClasses(
                  isCustomRangeEndInvalid,
                  isCustomDateRangeFilled
                )}`}
              >
                Data final
              </label>
              <input
                id={`${baseId}-range-end-date-input`}
                type="date"
                disabled={isScheduleReadOnly}
                placeholder="Selecione uma data"
                aria-invalid={isCustomRangeEndInvalid}
                title={isCustomRangeEndInvalid ? dateError : undefined}
                value={customRangeEndDateValue}
                onChange={(e) => onCustomDateRangeChange('endDate', e.target.value)}
                className={getBottomBorderInputClasses(
                  isCustomRangeEndInvalid,
                  isCustomDateRangeFilled
                )}
              />
            </div>
          </div>
        )}
      </div>}

      </div>}
    </div>
  );
};
