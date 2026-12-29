import React from 'react';
import {
  formatPrecipitationMm,
  type DailyWeatherForecast,
  type DayWeatherPeriod,
  type PeriodWeatherForecast,
  type WeatherKind,
} from '../../../../shared-utils/weather/dailyWeatherService';

export type WeatherTone = 'default' | 'inverted';

interface WeatherIconSvgProps {
  kind: WeatherKind;
  size?: number;
  className?: string;
  tone?: WeatherTone;
}

export const WeatherIconSvg: React.FC<WeatherIconSvgProps> = ({
  kind,
  size = 20,
  className = 'shrink-0',
  tone = 'default',
}) => {
  const isInverted = tone === 'inverted';
  const sunStroke = isInverted ? 'stroke-yellow-300' : 'stroke-amber-500 dark:stroke-amber-400';
  const cloudStroke = isInverted ? 'stroke-white/90' : 'stroke-slate-500 dark:stroke-slate-300';
  const fogStroke = isInverted ? 'stroke-blue-100' : 'stroke-slate-400 dark:stroke-slate-400';
  const rainStroke = isInverted ? 'stroke-sky-200' : 'stroke-blue-500 dark:stroke-sky-400';
  const snowFill = isInverted ? 'fill-sky-200' : 'fill-sky-500 dark:fill-sky-300';
  const stormCloudStroke = isInverted ? 'stroke-white/90' : 'stroke-slate-600 dark:stroke-slate-300';

  switch (kind) {
    case 'clear':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <circle cx="12" cy="12" r="4" className={sunStroke} strokeWidth="1.9" />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M4.7 12H2.5M21.5 12h-2.2M6.8 6.8 5.25 5.25M18.75 18.75 17.2 17.2M17.2 6.8l1.55-1.55M5.25 18.75 6.8 17.2"
            className={sunStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'partly_cloudy':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M14.5 9.6a3.1 3.1 0 0 0-5.4-1.7"
            className={sunStroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M11.6 3.1v1.7M6.3 5.3l1.2 1.2M16.9 5.3l-1.2 1.2M18.9 9.8h-1.6"
            className={sunStroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M7.5 19h8.75a3.25 3.25 0 0 0 .45-6.47 4.7 4.7 0 0 0-8.95-.78A3.65 3.65 0 0 0 7.5 19Z"
            className={cloudStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'cloudy':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M7.5 18h9.25a3.75 3.75 0 0 0 .52-7.46 5.25 5.25 0 0 0-10.17-.89A4.15 4.15 0 0 0 7.5 18Z"
            className={cloudStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'fog':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            className={fogStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5 17.25h14M7.25 20.25h9.5"
            className={fogStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'drizzle':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M7.5 14.25h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 7a3.55 3.55 0 0 0-.5 7.25Z"
            className={rainStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 17.4 8.9 19M12.6 17.9 12 19.5M15.6 17.4 15 19"
            className={rainStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'rain':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            className={rainStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 17.2 7.8 20.1M12.5 17.2l-1 2.9M16.2 17.2l-1 2.9"
            className={rainStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'snow':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            className={rainStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8.7" cy="18.2" r="1.15" className={snowFill} />
          <circle cx="12.1" cy="19.8" r="1.15" className={snowFill} />
          <circle cx="15.5" cy="18.2" r="1.15" className={snowFill} />
        </svg>
      );

    case 'storm':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            className={stormCloudStroke}
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="m13 13.7-2 3.5h2.4L11.6 21"
            className={sunStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

interface DayPeriodIconSvgProps {
  period: DayWeatherPeriod;
  size?: number;
  tone?: WeatherTone;
  className?: string;
}

/** SVG minimalista de período do dia: manhã em azul (nascer do sol) e tarde em amarelo (sol poente). */
export const DayPeriodIconSvg: React.FC<DayPeriodIconSvgProps> = ({
  period,
  size = 16,
  tone = 'default',
  className = 'shrink-0',
}) => {
  const isInverted = tone === 'inverted';

  if (period === 'morning') {
    const strokeClass = isInverted ? 'stroke-sky-200' : 'stroke-sky-500 dark:stroke-sky-400';
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        data-period-icon="morning"
        className={className}
      >
        <path d="M12 3v3.5M9.5 5.5 12 3l2.5 2.5" className={strokeClass} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4.9 12.1 6.4 13.6M19.1 12.1l-1.5 1.5" className={strokeClass} strokeWidth="1.85" strokeLinecap="round" />
        <path d="M7.5 17.5a4.5 4.5 0 0 1 9 0" className={strokeClass} strokeWidth="1.95" strokeLinecap="round" />
        <path d="M3 17.5h18" className={strokeClass} strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }

  const strokeClass = isInverted ? 'stroke-yellow-300' : 'stroke-amber-500 dark:stroke-amber-400';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      data-period-icon="afternoon"
      className={className}
    >
      <path d="M12 3.5V7M9.5 5.2 12 7.7l2.5-2.5" className={strokeClass} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.9 11.4 6.4 12.9M19.1 11.4l-1.5 1.5" className={strokeClass} strokeWidth="1.85" strokeLinecap="round" />
      <path d="M7.5 17.5a4.5 4.5 0 0 1 9 0" className={strokeClass} strokeWidth="1.95" strokeLinecap="round" />
      <path d="M3 17.5h18M6.5 20.5h11" className={strokeClass} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

interface WeatherRainIndicatorProps {
  forecast?: DailyWeatherForecast | null;
  size?: 'xs' | 'sm';
  align?: 'left' | 'right';
  tone?: WeatherTone;
  className?: string;
}

/** Indicador climático minimalista: ícone SVG de traço limpo + probabilidade (%) e volume (mm). */
export const WeatherRainIndicator: React.FC<WeatherRainIndicatorProps> = ({
  forecast,
  size = 'sm',
  align = 'left',
  tone = 'default',
  className = '',
}) => {
  if (!forecast) return null;

  const isInverted = tone === 'inverted';
  const iconSize = size === 'xs' ? 18 : 22;
  const percentClass = size === 'xs' ? 'text-[11px]' : 'text-xs';
  const mmClass = size === 'xs' ? 'text-[9px]' : 'text-[10px]';
  const mmText = formatPrecipitationMm(forecast.precipitationMm);

  return (
    <span
      data-testid={`weather-indicator-${forecast.isoDate}`}
      title={`${forecast.label} · ${forecast.rainProbability}% (${mmText})`}
      aria-label={`${forecast.label}, ${forecast.rainProbability}% de chuva, ${mmText}`}
      className={`inline-flex shrink-0 items-center gap-1.5 leading-none select-none ${className}`}
    >
      <WeatherIconSvg kind={forecast.kind} size={iconSize} tone={tone} />
      <span
        className={`flex flex-col gap-0.5 tabular-nums ${
          align === 'right' ? 'items-end text-right' : 'items-start text-left'
        }`}
      >
        <span
          className={`font-semibold leading-none ${
            isInverted ? 'text-white' : 'text-slate-800 dark:text-slate-100'
          } ${percentClass}`}
        >
          {forecast.rainProbability}%
        </span>
        <span
          className={`font-normal leading-none ${
            isInverted ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
          } ${mmClass}`}
        >
          {mmText}
        </span>
      </span>
    </span>
  );
};

interface PeriodWeatherSlotProps {
  isoDate: string;
  periodForecast: PeriodWeatherForecast;
  size: 'xs' | 'sm';
  tone: WeatherTone;
}

const PeriodWeatherSlot: React.FC<PeriodWeatherSlotProps> = ({
  isoDate,
  periodForecast,
  size,
  tone,
}) => {
  const isInverted = tone === 'inverted';
  const periodIconSize = size === 'xs' ? 14 : 16;
  const weatherIconSize = size === 'xs' ? 16 : 20;
  const percentClass = size === 'xs' ? 'text-[11px]' : 'text-xs';
  const mmClass = size === 'xs' ? 'text-[9px]' : 'text-[10px]';
  const mmText = formatPrecipitationMm(periodForecast.precipitationMm);

  return (
    <span
      data-testid={`weather-period-${isoDate}-${periodForecast.period}`}
      title={`${periodForecast.label}: ${periodForecast.conditionLabel} · ${periodForecast.rainProbability}% (${mmText})`}
      aria-label={`${periodForecast.label}: ${periodForecast.conditionLabel}, ${periodForecast.rainProbability}% de chuva, ${mmText}`}
      className="inline-flex shrink-0 items-center gap-1 leading-none select-none"
    >
      <span className="inline-flex items-center gap-0.5">
        <DayPeriodIconSvg period={periodForecast.period} size={periodIconSize} tone={tone} />
        <WeatherIconSvg kind={periodForecast.kind} size={weatherIconSize} tone={tone} />
      </span>
      <span className="flex flex-col items-start gap-0.5 text-left tabular-nums">
        <span
          className={`font-semibold leading-none ${
            isInverted ? 'text-white' : 'text-slate-800 dark:text-slate-100'
          } ${percentClass}`}
        >
          {periodForecast.rainProbability}%
        </span>
        <span
          className={`font-normal leading-none ${
            isInverted ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
          } ${mmClass}`}
        >
          {mmText}
        </span>
      </span>
    </span>
  );
};

interface WeatherPeriodIndicatorsProps {
  forecast?: DailyWeatherForecast | null;
  size?: 'xs' | 'sm';
  tone?: WeatherTone;
  layout?: 'row' | 'stacked';
  className?: string;
}

/** Exibe dois campos separados (Manhã e Tarde), cada um com ícone do período + condição + % e mm. */
export const WeatherPeriodIndicators: React.FC<WeatherPeriodIndicatorsProps> = ({
  forecast,
  size = 'sm',
  tone = 'default',
  layout = 'row',
  className = '',
}) => {
  if (!forecast) return null;

  const periods = [forecast.morning, forecast.afternoon].filter(
    (entry): entry is PeriodWeatherForecast => Boolean(entry),
  );

  if (periods.length === 0) {
    return <WeatherRainIndicator forecast={forecast} size={size} tone={tone} className={className} />;
  }

  const dividerClass =
    tone === 'inverted' ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700';

  if (layout === 'stacked') {
    return (
      <span
        data-testid={`weather-periods-${forecast.isoDate}`}
        className={`inline-flex shrink-0 flex-col items-start gap-1 ${className}`}
      >
        {periods.map((periodForecast) => (
          <PeriodWeatherSlot
            key={periodForecast.period}
            isoDate={forecast.isoDate}
            periodForecast={periodForecast}
            size={size}
            tone={tone}
          />
        ))}
      </span>
    );
  }

  return (
    <span
      data-testid={`weather-periods-${forecast.isoDate}`}
      className={`inline-flex shrink-0 flex-wrap items-center gap-2 sm:gap-2.5 ${className}`}
    >
      {periods.map((periodForecast, index) => (
        <React.Fragment key={periodForecast.period}>
          {index > 0 && <span aria-hidden="true" className={`h-5 w-px shrink-0 ${dividerClass}`} />}
          <PeriodWeatherSlot
            isoDate={forecast.isoDate}
            periodForecast={periodForecast}
            size={size}
            tone={tone}
          />
        </React.Fragment>
      ))}
    </span>
  );
};
