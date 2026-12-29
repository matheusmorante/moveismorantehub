import { useEffect, useState } from 'react';
import {
  extractIsoDateKey,
  fetchDailyWeatherForecast,
  getCachedDailyWeather,
  getWeatherCacheKey,
  type DailyWeatherForecast,
  type DailyWeatherMap,
  type WeatherCoordsInput,
} from '../../../shared-utils/weather/dailyWeatherService';

/** Carrega a previsão diária (até 16 dias) via Open-Meteo com cache compartilhado em memória. */
export function useDailyWeatherForecast(
  coords?: WeatherCoordsInput,
  enabled = true,
): DailyWeatherMap {
  const cacheKey = getWeatherCacheKey(coords);
  const [forecast, setForecast] = useState<DailyWeatherMap>(
    () => (enabled ? getCachedDailyWeather(coords) ?? {} : {}),
  );

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    const cached = getCachedDailyWeather(coords);
    if (cached) {
      setForecast(cached);
      return () => {
        active = false;
      };
    }

    void fetchDailyWeatherForecast(coords).then((data) => {
      if (active) setForecast(data);
    });

    return () => {
      active = false;
    };
  }, [cacheKey, enabled]);

  return forecast;
}

/** Retorna a previsão diária de uma data específica (`YYYY-MM-DD`), se dentro da janela disponível. */
export function useDayWeather(
  isoDate?: string | null,
  coords?: WeatherCoordsInput,
): DailyWeatherForecast | null {
  const normalizedDate = extractIsoDateKey(isoDate);
  const forecast = useDailyWeatherForecast(coords, Boolean(normalizedDate));
  if (!normalizedDate) return null;
  return forecast[normalizedDate] ?? null;
}
