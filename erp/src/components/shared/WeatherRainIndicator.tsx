import React from 'react';
import {
  formatPrecipitationMm,
  type DailyWeatherForecast,
  type WeatherKind,
} from '../../../../shared-utils/weather/dailyWeatherService';

interface WeatherIconSvgProps {
  kind: WeatherKind;
  size?: number;
  className?: string;
}

export const WeatherIconSvg: React.FC<WeatherIconSvgProps> = ({
  kind,
  size = 20,
  className = 'shrink-0',
}) => {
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
          <circle
            cx="12"
            cy="12"
            r="4"
            className="stroke-amber-500 dark:stroke-amber-400"
            strokeWidth="1.9"
          />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M4.7 12H2.5M21.5 12h-2.2M6.8 6.8 5.25 5.25M18.75 18.75 17.2 17.2M17.2 6.8l1.55-1.55M5.25 18.75 6.8 17.2"
            className="stroke-amber-500 dark:stroke-amber-400"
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
            className="stroke-amber-500 dark:stroke-amber-400"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M11.6 3.1v1.7M6.3 5.3l1.2 1.2M16.9 5.3l-1.2 1.2M18.9 9.8h-1.6"
            className="stroke-amber-500 dark:stroke-amber-400"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M7.5 19h8.75a3.25 3.25 0 0 0 .45-6.47 4.7 4.7 0 0 0-8.95-.78A3.65 3.65 0 0 0 7.5 19Z"
            className="stroke-slate-500 dark:stroke-slate-300"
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
            className="stroke-slate-500 dark:stroke-slate-300"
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
            className="stroke-slate-400 dark:stroke-slate-400"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5 17.25h14M7.25 20.25h9.5"
            className="stroke-slate-400 dark:stroke-slate-400"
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
            className="stroke-blue-500 dark:stroke-sky-400"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 17.4 8.9 19M12.6 17.9 12 19.5M15.6 17.4 15 19"
            className="stroke-blue-500 dark:stroke-sky-400"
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
            className="stroke-blue-500 dark:stroke-sky-400"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 17.2 7.8 20.1M12.5 17.2l-1 2.9M16.2 17.2l-1 2.9"
            className="stroke-blue-500 dark:stroke-sky-400"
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
            className="stroke-sky-500 dark:stroke-sky-300"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8.7" cy="18.2" r="1.15" className="fill-sky-500 dark:fill-sky-300" />
          <circle cx="12.1" cy="19.8" r="1.15" className="fill-sky-500 dark:fill-sky-300" />
          <circle cx="15.5" cy="18.2" r="1.15" className="fill-sky-500 dark:fill-sky-300" />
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
            className="stroke-slate-600 dark:stroke-slate-300"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="m13 13.7-2 3.5h2.4L11.6 21"
            className="stroke-amber-500 dark:stroke-amber-400"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

interface WeatherRainIndicatorProps {
  forecast?: DailyWeatherForecast | null;
  size?: 'xs' | 'sm';
  align?: 'left' | 'right';
  className?: string;
}

/** Indicador climático minimalista: ícone SVG de traço limpo + probabilidade (%) e volume (mm). */
export const WeatherRainIndicator: React.FC<WeatherRainIndicatorProps> = ({
  forecast,
  size = 'sm',
  align = 'left',
  className = '',
}) => {
  if (!forecast) return null;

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
      <WeatherIconSvg kind={forecast.kind} size={iconSize} />
      <span
        className={`flex flex-col gap-0.5 tabular-nums ${
          align === 'right' ? 'items-end text-right' : 'items-start text-left'
        }`}
      >
        <span className={`font-semibold leading-none text-slate-800 dark:text-slate-100 ${percentClass}`}>
          {forecast.rainProbability}%
        </span>
        <span className={`font-normal leading-none text-slate-500 dark:text-slate-400 ${mmClass}`}>
          {mmText}
        </span>
      </span>
    </span>
  );
};
