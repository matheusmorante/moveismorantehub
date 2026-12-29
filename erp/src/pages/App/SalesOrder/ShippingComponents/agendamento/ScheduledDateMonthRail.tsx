import React from 'react';
import { AlertCircle, Check, ExternalLink, Loader2 } from 'lucide-react';
import type Order from '@/pages/types/order.type';
import { formatOperationsCountLabel } from '@/hooks/useScheduledDayOperations';
import {
  resolveWeatherForOperationPeriod,
  type DailyWeatherMap,
  type OperationWeatherTimeSelection,
} from '../../../../../../../shared-utils/weather/dailyWeatherService';
import { WeatherRainIndicator } from '@/components/shared/WeatherRainIndicator';

export type ScheduledDateOption = {
  isoDate: string;
  formattedDate: string;
  weekday: string;
  label: string;
  kind: 'today' | 'tomorrow' | 'weekday';
};

type ScheduledDateMonthGroup = {
  key: string;
  label: string;
  monthName: string;
  options: ScheduledDateOption[];
};

interface ScheduledDateMonthRailProps {
  options: ScheduledDateOption[];
  selectedDate: string;
  disabled: boolean;
  dateError?: string;
  weatherByDate?: DailyWeatherMap;
  weatherTimeSelection?: OperationWeatherTimeSelection;
  operationsByDate?: Record<string, Order[]>;
  isOperationsLoading?: boolean;
  operationsError?: string;
  hasLoadedOperations?: boolean;
  onSelectDate: (option: ScheduledDateOption) => void;
  onOpenDayOperations?: (option: ScheduledDateOption) => void;
}

const monthYearFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthNameFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  timeZone: 'UTC',
});
const accessibleDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const capitalizeDateLabel = (value: string): string =>
  value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1);

export const ScheduledDateMonthRail = ({
  options,
  selectedDate,
  disabled,
  dateError,
  weatherByDate,
  weatherTimeSelection,
  operationsByDate,
  isOperationsLoading = false,
  operationsError = '',
  hasLoadedOperations = false,
  onSelectDate,
  onOpenDayOperations,
}: ScheduledDateMonthRailProps) => {
  const selectedDateCardRef = React.useRef<HTMLButtonElement | null>(null);
  const dateMonthGroups = options.reduce<ScheduledDateMonthGroup[]>((groups, option) => {
    const date = new Date(option.isoDate + 'T12:00:00.000Z');
    const key = option.isoDate.slice(0, 7);
    let group = groups.find((candidate) => candidate.key === key);

    if (!group) {
      group = {
        key,
        label: capitalizeDateLabel(monthYearFormatter.format(date)),
        monthName: capitalizeDateLabel(monthNameFormatter.format(date)),
        options: [],
      };
      groups.push(group);
    }

    group.options.push(option);
    return groups;
  }, []);

  React.useEffect(() => {
    selectedDateCardRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }, [selectedDate]);

  return (
    <div className="flex flex-col gap-4">
      {dateMonthGroups.map((group, groupIndex) => (
        <section
          key={group.key}
          aria-label={group.label}
          className={groupIndex > 0 ? 'border-t border-slate-200 pt-4 dark:border-slate-700' : ''}
        >
          <h4 className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
            {group.label}
          </h4>
          <div
            role="group"
            aria-label={'Dias de ' + group.label}
            className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth pb-2"
          >
            {group.options.map((option) => {
              const date = new Date(option.isoDate + 'T12:00:00.000Z');
              const isSelected = option.isoDate === selectedDate;
              const hasSelectionError = isSelected && Boolean(dateError);
              const dayNumber = String(date.getUTCDate()).padStart(2, '0');
              const footerLabel =
                option.kind === 'today' || option.kind === 'tomorrow'
                  ? capitalizeDateLabel(option.weekday)
                  : group.monthName;
              const cardStateClass = hasSelectionError
                ? 'border-2 border-red-500 bg-red-50/70 text-red-700 dark:border-red-400 dark:bg-red-950/30 dark:text-red-300'
                : isSelected
                  ? 'border-2 border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600';
              const checkTestId =
                option.kind === 'today'
                  ? 'card-check-today'
                  : option.kind === 'tomorrow'
                    ? 'card-check-tomorrow'
                    : 'card-check-weekday-' + option.isoDate;
              const dayOperationsCount = operationsByDate?.[option.isoDate]?.length ?? 0;
              const dayCountLabel = formatOperationsCountLabel(dayOperationsCount);
              const showOperationsLoading = isOperationsLoading && !hasLoadedOperations;
              const showOperationsError = Boolean(operationsError) && !hasLoadedOperations;
              const triggerTextClass = hasSelectionError
                ? 'text-red-700 hover:bg-red-100/70 dark:text-red-300 dark:hover:bg-red-900/40'
                : isSelected
                  ? 'text-blue-700 hover:bg-blue-100/70 dark:text-blue-300 dark:hover:bg-blue-900/40'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300';
              const accessibleDate = accessibleDateFormatter.format(date);

              if (!onOpenDayOperations) {
                return (
                  <button
                    key={option.isoDate}
                    ref={isSelected ? selectedDateCardRef : undefined}
                    type="button"
                    disabled={disabled}
                    aria-label={
                      option.label +
                      ', ' +
                      capitalizeDateLabel(option.weekday) +
                      ', ' +
                      accessibleDate
                    }
                    aria-pressed={isSelected}
                    onClick={() => onSelectDate(option)}
                    className={
                      'relative flex min-h-[154px] w-[8.75rem] shrink-0 snap-center flex-col items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-center shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-40 ' +
                      cardStateClass
                    }
                  >
                    <span className="text-sm font-medium leading-tight">{option.label}</span>
                    <span className="text-2xl font-semibold leading-none">{dayNumber}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{footerLabel}</span>
                    <WeatherRainIndicator
                      forecast={resolveWeatherForOperationPeriod(
                        weatherByDate?.[option.isoDate],
                        weatherTimeSelection,
                      )}
                      size="xs"
                      className="mt-1"
                    />
                    {isSelected && (
                      <Check
                        data-testid={checkTestId}
                        aria-hidden="true"
                        className="absolute right-2 top-2 h-4 w-4 text-blue-600 dark:text-blue-400"
                      />
                    )}
                  </button>
                );
              }

              return (
                <div
                  key={option.isoDate}
                  className={
                    'relative flex min-h-[168px] w-[8.75rem] shrink-0 snap-center flex-col items-center justify-between gap-1 rounded-xl px-2 py-2 text-center shadow-sm transition-colors sm:w-40 ' +
                    cardStateClass +
                    (disabled ? ' opacity-50' : '')
                  }
                >
                  <button
                    ref={isSelected ? selectedDateCardRef : undefined}
                    type="button"
                    disabled={disabled}
                    aria-label={
                      option.label +
                      ', ' +
                      capitalizeDateLabel(option.weekday) +
                      ', ' +
                      accessibleDate
                    }
                    aria-pressed={isSelected}
                    onClick={() => onSelectDate(option)}
                    className="flex w-full flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed"
                  >
                    <span className="text-sm font-medium leading-tight">{option.label}</span>
                    <span className="text-2xl font-semibold leading-none">{dayNumber}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{footerLabel}</span>
                    <WeatherRainIndicator
                      forecast={resolveWeatherForOperationPeriod(
                        weatherByDate?.[option.isoDate],
                        weatherTimeSelection,
                      )}
                      size="xs"
                      className="mt-1"
                    />
                    {isSelected && (
                      <Check
                        data-testid={checkTestId}
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2 top-2 h-4 w-4 text-blue-600 dark:text-blue-400"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid={`day-operations-trigger-${option.isoDate}`}
                    aria-busy={showOperationsLoading || undefined}
                    title={
                      showOperationsError
                        ? operationsError
                        : `Abrir ${dayCountLabel} de ${accessibleDate}`
                    }
                    aria-label={
                      showOperationsError
                        ? `Erro ao carregar operações em ${accessibleDate}. Clique para tentar novamente.`
                        : showOperationsLoading
                          ? `Carregando operações de ${accessibleDate}`
                          : `Ver ${dayCountLabel} agendadas em ${accessibleDate}`
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenDayOperations(option);
                    }}
                    className={
                      'inline-flex min-h-7 w-full shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ' +
                      triggerTextClass
                    }
                  >
                    {showOperationsLoading ? (
                      <>
                        <Loader2 aria-hidden="true" className="h-3 w-3 shrink-0 animate-spin" />
                        <span>Carregando...</span>
                      </>
                    ) : showOperationsError ? (
                      <>
                        <AlertCircle aria-hidden="true" className="h-3 w-3 shrink-0" />
                        <span className="border-b border-dashed border-current pb-px">
                          Operações
                        </span>
                        <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
                      </>
                    ) : (
                      <>
                        <span className="border-b border-dashed border-current pb-px">
                          {dayCountLabel}
                        </span>
                        <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
