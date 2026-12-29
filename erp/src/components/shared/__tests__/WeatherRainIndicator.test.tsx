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
  resolveWeatherForOperationPeriod,
} from '../../../../../shared-utils/weather/dailyWeatherService';
import { WeatherPeriodIndicators, WeatherRainIndicator } from '../WeatherRainIndicator';
import { ScheduledDateMonthRail } from '@/pages/App/SalesOrder/ShippingComponents/agendamento/ScheduledDateMonthRail';

describe('serviço de clima (Open-Meteo) e indicadores de manhã/tarde', () => {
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

  it('mapeia códigos WMO e resume períodos manhã (06h-11h) e tarde (12h-17h) do Open-Meteo', () => {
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
      hourly: {
        time: [
          '2026-12-30T05:00',
          '2026-12-30T08:00',
          '2026-12-30T10:00',
          '2026-12-30T13:00',
          '2026-12-30T16:00',
          '2026-12-30T19:00',
        ],
        weather_code: [95, 1, 2, 3, 63, 95],
        precipitation_probability: [99, 10, 20, 45, 78, 99],
        precipitation: [10, 0, 0.2, 1.1, 4.3, 12],
      },
    });

    expect(parsed['2026-12-29']).toMatchObject({ kind: 'clear', rainProbability: 5, precipitationMm: 0 });
    expect(parsed['2026-12-30']).toMatchObject({ kind: 'rain', rainProbability: 78, precipitationMm: 8.5 });
    expect(parsed['2026-12-30']?.morning).toEqual({
      period: 'morning',
      label: 'Manhã',
      weatherCode: 2,
      kind: 'partly_cloudy',
      conditionLabel: 'Parcialmente nublado',
      rainProbability: 20,
      precipitationMm: 0.2,
    });
    expect(parsed['2026-12-30']?.afternoon).toEqual({
      period: 'afternoon',
      label: 'Tarde',
      weatherCode: 63,
      kind: 'rain',
      conditionLabel: 'Chuva',
      rainProbability: 78,
      precipitationMm: 5.4,
    });
    // Dia todo comercial (09h–18h): inclui 10h, 13h e 16h; exclui 05h, 08h e 19h
    expect(parsed['2026-12-30']?.fullDay).toEqual({
      label: 'Dia todo (09h–18h)',
      weatherCode: 63,
      kind: 'rain',
      conditionLabel: 'Chuva',
      rainProbability: 78,
      precipitationMm: 5.6,
    });
    expect(parsed['2026-12-31']).toBeUndefined();
  });

  it('solicita dados diários e horários na mesma requisição com cache por coordenada', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        daily: {
          time: ['2026-12-29'],
          weather_code: [61],
          precipitation_probability_max: [80],
          precipitation_sum: [3.2],
        },
        hourly: {
          time: ['2026-12-29T09:00', '2026-12-29T15:00'],
          weather_code: [0, 61],
          precipitation_probability: [10, 80],
          precipitation: [0, 3.2],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchDailyWeatherForecast([-49.171, -25.351]);
    const second = await fetchDailyWeatherForecast([-49.169, -25.352]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'hourly=weather_code,precipitation_probability,precipitation',
    );
    expect(first['2026-12-29']?.morning?.rainProbability).toBe(10);
    expect(first['2026-12-29']?.afternoon?.rainProbability).toBe(80);
    expect(second['2026-12-29']?.kind).toBe('rain');

    clearDailyWeatherCache();
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const fallback = await fetchDailyWeatherForecast([-49.27, -25.43]);
    expect(fallback).toEqual({});
  });

  it('renderiza períodos na Agenda e no Cronograma com SVGs de manhã e tarde e resolve o clima do card conforme o período da operação', () => {
    const dayForecast = {
      isoDate: '2026-12-29',
      weatherCode: 63,
      kind: 'rain' as const,
      label: 'Chuva',
      rainProbability: 60,
      precipitationMm: 9.4,
      morning: {
        period: 'morning' as const,
        label: 'Manhã' as const,
        weatherCode: 0,
        kind: 'clear' as const,
        conditionLabel: 'Céu limpo',
        rainProbability: 5,
        precipitationMm: 0,
      },
      afternoon: {
        period: 'afternoon' as const,
        label: 'Tarde' as const,
        weatherCode: 63,
        kind: 'rain' as const,
        conditionLabel: 'Chuva',
        rainProbability: 85,
        precipitationMm: 8.5,
      },
      fullDay: {
        label: 'Dia todo (09h–18h)',
        weatherCode: 63,
        kind: 'rain' as const,
        conditionLabel: 'Chuva',
        rainProbability: 72,
        precipitationMm: 6.2,
      },
    };
    const weatherByDate = { '2026-12-29': dayForecast };

    // Agenda/Cronograma: dois slots com SVG de período (manhã e tarde) + ícone da condição
    const { rerender } = render(<WeatherPeriodIndicators forecast={dayForecast} />);
    const morningSlot = screen.getByTestId('weather-period-2026-12-29-morning');
    const afternoonSlot = screen.getByTestId('weather-period-2026-12-29-afternoon');
    expect(morningSlot.textContent).toBe('5%0,0 mm');
    expect(morningSlot.querySelectorAll('svg').length).toBe(2);
    expect(morningSlot.querySelector('[data-period-icon="morning"]')).not.toBeNull();
    expect(afternoonSlot.textContent).toBe('85%8,5 mm');
    expect(afternoonSlot.querySelectorAll('svg').length).toBe(2);
    expect(afternoonSlot.querySelector('[data-period-icon="afternoon"]')).not.toBeNull();

    // Card do dia no agendamento da operação: apenas 1 indicador alinhado ao período escolhido
    const cardOptions = [
      { isoDate: '2026-12-29', formattedDate: '29/12/2026', weekday: 'terça-feira', label: 'Hoje', kind: 'today' as const },
    ];
    rerender(
      <ScheduledDateMonthRail
        options={cardOptions}
        selectedDate="2026-12-29"
        disabled={false}
        weatherByDate={weatherByDate}
        weatherTimeSelection={{ mode: 'morning' }}
        onSelectDate={vi.fn()}
      />,
    );
    const cardMorningIndicator = screen.getByTestId('weather-indicator-2026-12-29');
    expect(cardMorningIndicator.textContent).toBe('5%0,0 mm');
    expect(cardMorningIndicator.querySelectorAll('svg').length).toBe(1);
    expect(cardMorningIndicator.getAttribute('aria-label')).toContain('Manhã');
    expect(screen.queryByTestId('weather-period-2026-12-29-afternoon')).toBeNull();

    rerender(
      <ScheduledDateMonthRail
        options={cardOptions}
        selectedDate="2026-12-29"
        disabled={false}
        weatherByDate={weatherByDate}
        weatherTimeSelection={{ mode: 'afternoon' }}
        onSelectDate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('weather-indicator-2026-12-29').textContent).toBe('85%8,5 mm');

    rerender(
      <ScheduledDateMonthRail
        options={cardOptions}
        selectedDate="2026-12-29"
        disabled={false}
        weatherByDate={weatherByDate}
        weatherTimeSelection={{ mode: 'full_day' }}
        onSelectDate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('weather-indicator-2026-12-29').textContent).toBe('72%6,2 mm');
    expect(screen.getByTestId('weather-indicator-2026-12-29').getAttribute('aria-label')).toContain(
      'Dia todo (09h–18h)',
    );

    // Regras de horário específico e faixa personalizada
    expect(
      resolveWeatherForOperationPeriod(dayForecast, { mode: 'custom_time', time: '10:30' })?.rainProbability,
    ).toBe(5);
    expect(
      resolveWeatherForOperationPeriod(dayForecast, { mode: 'custom_time', time: '15:00' })?.rainProbability,
    ).toBe(85);
    expect(
      resolveWeatherForOperationPeriod(dayForecast, { mode: 'custom_time_range', startTime: '09:00', endTime: '11:30' })?.rainProbability,
    ).toBe(5);
    expect(
      resolveWeatherForOperationPeriod(dayForecast, { mode: 'custom_time_range', startTime: '14:00', endTime: '17:00' })?.rainProbability,
    ).toBe(85);
    expect(
      resolveWeatherForOperationPeriod(dayForecast, { mode: 'custom_time_range', startTime: '10:00', endTime: '15:00' })?.rainProbability,
    ).toBe(72);
    expect(resolveWeatherForOperationPeriod(dayForecast, null)?.rainProbability).toBe(72);
  });

  it('usa fallback para indicador diário quando não há dados horários e não renderiza sem previsão', () => {
    const { container, rerender } = render(<WeatherPeriodIndicators forecast={null} />);
    expect(container.firstChild).toBeNull();

    rerender(
      <WeatherPeriodIndicators
        forecast={{
          isoDate: '2026-12-29',
          weatherCode: 0,
          kind: 'clear',
          label: 'Céu limpo',
          rainProbability: 10,
          precipitationMm: 0,
        }}
      />,
    );
    expect(screen.getByTestId('weather-indicator-2026-12-29').textContent).toBe('10%0,0 mm');

    rerender(<WeatherRainIndicator forecast={null} />);
    expect(container.firstChild).toBeNull();
  });
});
