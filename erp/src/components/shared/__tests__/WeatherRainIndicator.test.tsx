// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
  clearDailyWeatherCache,
  fetchDailyWeatherForecast,
  mapWmoCodeToWeather,
  normalizeWeatherCoords,
  parseOpenMeteoDailyResponse,
} from '../../../../../shared-utils/weather/dailyWeatherService';
import { WeatherRainIndicator } from '../WeatherRainIndicator';
import { ScheduledDateMonthRail } from '@/pages/App/SalesOrder/ShippingComponents/agendamento/ScheduledDateMonthRail';

describe('serviço de clima diário (Open-Meteo) e indicador minimalista', () => {
  beforeEach(() => {
    clearDailyWeatherCache();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    clearDailyWeatherCache();
  });

  it('normaliza coordenadas de tupla GeoJSON [lng, lat], objeto { latitude, longitude } e fallback da loja', () => {
    expect(normalizeWeatherCoords([-49.2731, -25.4284])).toEqual({
      latitude: -25.43,
      longitude: -49.27,
    });
    expect(normalizeWeatherCoords({ latitude: -25.35205, longitude: -49.16948 })).toEqual({
      latitude: -25.35,
      longitude: -49.17,
    });
    expect(normalizeWeatherCoords(undefined)).toEqual({
      latitude: -25.35,
      longitude: -49.17,
    });
  });

  it('mapeia códigos WMO e faz parse seguro da resposta Open-Meteo', () => {
    expect(mapWmoCodeToWeather(0)).toEqual({ kind: 'clear', label: 'Céu limpo' });
    expect(mapWmoCodeToWeather(2)).toEqual({ kind: 'partly_cloudy', label: 'Parcialmente nublado' });
    expect(mapWmoCodeToWeather(63)).toEqual({ kind: 'rain', label: 'Chuva' });
    expect(mapWmoCodeToWeather(95)).toEqual({ kind: 'storm', label: 'Tempestade' });

    const parsed = parseOpenMeteoDailyResponse({
      daily: {
        time: ['2026-12-29', '2026-12-30', '2026-12-31'],
        weather_code: [0, 61, 3],
        precipitation_probability_max: [5, 78.4, null],
        precipitation_sum: [0, 8.54, 1.2],
      },
    });

    expect(parsed['2026-12-29']).toMatchObject({ kind: 'clear', rainProbability: 5, precipitationMm: 0 });
    expect(parsed['2026-12-30']).toMatchObject({ kind: 'rain', rainProbability: 78, precipitationMm: 8.5 });
    expect(parsed['2026-12-31']).toBeUndefined();
  });

  it('faz cache por coordenada arredondada e falha silenciosamente sem quebrar a UI', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        daily: {
          time: ['2026-12-29'],
          weather_code: [61],
          precipitation_probability_max: [80],
          precipitation_sum: [3.2],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchDailyWeatherForecast([-49.171, -25.351]);
    const second = await fetchDailyWeatherForecast([-49.169, -25.352]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first['2026-12-29']?.rainProbability).toBe(80);
    expect(first['2026-12-29']?.precipitationMm).toBe(3.2);
    expect(second['2026-12-29']?.kind).toBe('rain');

    clearDailyWeatherCache();
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const fallback = await fetchDailyWeatherForecast([-49.27, -25.43]);
    expect(fallback).toEqual({});
  });

  it('renderiza apenas o SVG, a porcentagem e o volume em mm nos cards de dias do agendamento', () => {
    const weatherByDate = {
      '2026-12-29': {
        isoDate: '2026-12-29',
        weatherCode: 0,
        kind: 'clear' as const,
        label: 'Céu limpo',
        rainProbability: 5,
        precipitationMm: 0,
      },
      '2026-12-30': {
        isoDate: '2026-12-30',
        weatherCode: 63,
        kind: 'rain' as const,
        label: 'Chuva',
        rainProbability: 85,
        precipitationMm: 8.5,
      },
    };

    render(
      <ScheduledDateMonthRail
        options={[
          { isoDate: '2026-12-29', formattedDate: '29/12/2026', weekday: 'terça-feira', label: 'Hoje', kind: 'today' },
          { isoDate: '2026-12-30', formattedDate: '30/12/2026', weekday: 'quarta-feira', label: 'Amanhã', kind: 'tomorrow' },
        ]}
        selectedDate="2026-12-29"
        disabled={false}
        weatherByDate={weatherByDate}
        onSelectDate={vi.fn()}
      />,
    );

    const todayIndicator = screen.getByTestId('weather-indicator-2026-12-29');
    const tomorrowIndicator = screen.getByTestId('weather-indicator-2026-12-30');

    expect(todayIndicator.textContent).toBe('5%0,0 mm');
    expect(todayIndicator.querySelector('svg')).toBeTruthy();
    expect(tomorrowIndicator.textContent).toBe('85%8,5 mm');
    expect(tomorrowIndicator.querySelector('svg')).toBeTruthy();
  });

  it('não renderiza nada quando não há previsão disponível para a data', () => {
    const { container } = render(<WeatherRainIndicator forecast={null} />);
    expect(container.firstChild).toBeNull();
  });
});
