import { Check, Sun, Sunrise } from 'lucide-react';
import {
  type TimeScheduleMode,
  getCardContainerClasses,
  getCardIconClasses,
  getCardTitleClasses,
} from '../agendamentoSessionMemory';

interface ScheduledFixedPresetOption {
  mode: 'morning' | 'afternoon' | 'full_day';
  title: string;
  rangeLabel: string;
  checkTestId: string;
  icon: 'sunrise' | 'sun';
  iconAriaHidden?: boolean;
}

const SCHEDULED_FIXED_PRESET_OPTIONS: ScheduledFixedPresetOption[] = [
  {
    mode: 'morning',
    title: 'De manhã',
    rangeLabel: '(09:00 às 12:00)',
    checkTestId: 'card-check-morning',
    icon: 'sunrise',
  },
  {
    mode: 'afternoon',
    title: 'À tarde',
    rangeLabel: '(13:00 às 18:00)',
    checkTestId: 'card-check-afternoon',
    icon: 'sun',
  },
  {
    mode: 'full_day',
    title: 'O dia todo',
    rangeLabel: '(09:00 às 18:00)',
    checkTestId: 'card-check-full-day',
    icon: 'sun',
    iconAriaHidden: true,
  },
];

interface ScheduledFixedPresetCardsProps {
  effectiveTimeMode: TimeScheduleMode;
  disabled: boolean;
  onSelect: (mode: NonNullable<TimeScheduleMode>) => void;
}

/** Lista de cards selecionáveis para faixas horárias pré-definidas de agendamento. */
export function ScheduledFixedPresetCards({
  effectiveTimeMode,
  disabled,
  onSelect,
}: ScheduledFixedPresetCardsProps) {
  return (
    <>
      {SCHEDULED_FIXED_PRESET_OPTIONS.map((option) => {
        const selected = effectiveTimeMode === option.mode;
        const Icon = option.icon === 'sunrise' ? Sunrise : Sun;
        return (
          <button
            key={option.mode}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onSelect(option.mode)}
            className={`${getCardContainerClasses(
              selected
            )} flex h-full items-center justify-center px-4 py-3.5 text-center`}
          >
            <div className="flex min-w-0 flex-col items-center justify-center gap-1 text-center">
              <div className="flex items-center justify-center gap-1">
                <Icon
                  aria-hidden={option.iconAriaHidden}
                  className={`h-4 w-4 shrink-0 ${getCardIconClasses(selected)}`}
                />
                <span className={`text-sm font-bold leading-tight ${getCardTitleClasses(selected)}`}>
                  {option.title}
                </span>
                {selected && (
                  <Check
                    data-testid={option.checkTestId}
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                )}
              </div>
              <span
                className={`text-xs font-medium ${
                  selected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {option.rangeLabel}
              </span>
            </div>
          </button>
        );
      })}
    </>
  );
}
