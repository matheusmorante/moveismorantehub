import React from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  getSaoPauloDayInfo,
  isValidScheduleDate,
} from '../../../../../../../shared-utils/commercialOrderRules';
import {
  resolveWeatherForOperationPeriod,
  type OperationWeatherTimeSelection,
  type WeatherCoordsInput,
} from '../../../../../../../shared-utils/weather/dailyWeatherService';
import { useDailyWeatherForecast } from '@/hooks/useDailyWeather';
import { useScheduledDayOperations } from '@/hooks/useScheduledDayOperations';
import { WeatherRainIndicator } from '@/components/shared/WeatherRainIndicator';
import {
  DateScheduleMode,
} from './agendamentoSessionMemory';
import { DayOperationsModal } from './DayOperationsModal';
import { ScheduleModeToggle } from './ScheduleModeToggle';
import {
  ScheduledDateMonthRail,
  type ScheduledDateOption,
} from './ScheduledDateMonthRail';
import { ScheduledDateRangeCard } from './ScheduledDateRangeCard';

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
  weatherCoords?: WeatherCoordsInput;
  weatherTimeSelection?: OperationWeatherTimeSelection;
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
  weatherCoords,
  weatherTimeSelection,
}: ScheduledDateCardsSectionProps) => {
  const weatherByDate = useDailyWeatherForecast(weatherCoords, isExpanded);
  const [isCustomDateRangeExpanded, setIsCustomDateRangeExpanded] = React.useState(
    effectiveDateMode === 'custom_date_range'
  );
  const [activeDayModalOption, setActiveDayModalOption] =
    React.useState<ScheduledDateOption | null>(null);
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
  const operationsRangeStart = quickDateOptions[0]?.isoDate ?? '';
  const operationsRangeEnd = quickDateOptions[quickDateOptions.length - 1]?.isoDate ?? '';
  const shouldLoadDayOperations = isExpanded && !isCustomDateRangeSelected;
  const {
    operationsByDate,
    isLoading: isOperationsLoading,
    hasLoaded: hasLoadedOperations,
    error: operationsError,
    reload: reloadDayOperations,
  } = useScheduledDayOperations(
    operationsRangeStart,
    operationsRangeEnd,
    shouldLoadDayOperations,
  );

  React.useEffect(() => {
    if (!shouldLoadDayOperations && activeDayModalOption) {
      setActiveDayModalOption(null);
    }
  }, [shouldLoadDayOperations, activeDayModalOption]);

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
          weatherByDate={weatherByDate}
          weatherTimeSelection={weatherTimeSelection}
          operationsByDate={operationsByDate}
          isOperationsLoading={isOperationsLoading}
          operationsError={operationsError}
          hasLoadedOperations={hasLoadedOperations}
          onSelectDate={(option) => {
            if (option.kind === 'today') onSelectDateMode('today');
            else if (option.kind === 'tomorrow') onSelectDateMode('tomorrow');
            else onCustomDateChange(option.isoDate);
          }}
          onOpenDayOperations={(option) => setActiveDayModalOption(option)}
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
            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
          >
            <div className="flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Data selecionada:</span>
              <strong className="font-semibold text-slate-800 dark:text-slate-100">
                {selectedFixedDateLabel}
              </strong>
            </div>
            <WeatherRainIndicator
              forecast={resolveWeatherForOperationPeriod(
                weatherByDate[selectedQuickDate],
                weatherTimeSelection,
              )}
              size="xs"
            />
          </div>
        )}
      </div>
      </>
      )}

      {isCustomDateRangeSelected && (
        <ScheduledDateRangeCard
          baseId={baseId}
          panelId={customDateRangePanelId}
          isScheduleReadOnly={isScheduleReadOnly}
          isExpanded={isCustomDateRangeExpanded}
          onToggleOrSelect={() => {
            if (isCustomDateRangeSelected) {
              setIsCustomDateRangeExpanded((expanded) => !expanded);
              return;
            }
            onSelectDateMode('custom_date_range');
            setIsCustomDateRangeExpanded(true);
          }}
          isInvalid={isCustomDateRangeInvalid}
          isFilled={isCustomDateRangeFilled}
          isValid={isCustomDateRangeValid}
          isRangeStartInvalid={isCustomRangeStartInvalid}
          isRangeEndInvalid={isCustomRangeEndInvalid}
          dateError={dateError}
          startDateValue={customRangeStartDateValue}
          endDateValue={customRangeEndDateValue}
          onDateRangeChange={onCustomDateRangeChange}
        />
      )}

      </div>}

      {activeDayModalOption && (
        <DayOperationsModal
          isoDate={activeDayModalOption.isoDate}
          dayLabel={activeDayModalOption.label}
          weekday={activeDayModalOption.weekday}
          orders={operationsByDate[activeDayModalOption.isoDate] ?? []}
          isLoading={isOperationsLoading}
          error={operationsError}
          onRetry={reloadDayOperations}
          onClose={() => setActiveDayModalOption(null)}
        />
      )}
    </div>
  );
};
