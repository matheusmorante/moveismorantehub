import React from 'react';
import { Check } from 'lucide-react';
import type { DailyWeatherMap } from '../../../../../../../shared-utils/weather/dailyWeatherService';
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
  onSelectDate: (option: ScheduledDateOption) => void;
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
  onSelectDate,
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
                    accessibleDateFormatter.format(date)
                  }
                  aria-pressed={isSelected}
                  onClick={() => onSelectDate(option)}
                  className={
                    'relative flex min-h-[132px] w-[8.75rem] shrink-0 snap-center flex-col items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-center shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-40 ' +
                    cardStateClass
                  }
                >
                  <span className="text-sm font-medium leading-tight">{option.label}</span>
                  <span className="text-2xl font-semibold leading-none">{dayNumber}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{footerLabel}</span>
                  <WeatherRainIndicator
                    forecast={weatherByDate?.[option.isoDate]}
                    size="xs"
                    align="left"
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
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
