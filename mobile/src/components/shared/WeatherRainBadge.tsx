import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  formatPrecipitationMm,
  type DailyWeatherForecast,
  type WeatherKind,
} from '../../../../shared-utils/weather/dailyWeatherService';

interface WeatherIconProps {
  kind: WeatherKind;
  size: number;
  dark: boolean;
}

const WeatherIconSvg: React.FC<WeatherIconProps> = ({ kind, size, dark }) => {
  const sunStroke = dark ? '#fbbf24' : '#eab308';
  const cloudStroke = dark ? '#cbd5e1' : '#64748b';
  const rainStroke = dark ? '#38bdf8' : '#3b82f6';
  const fogStroke = '#94a3b8';

  switch (kind) {
    case 'clear':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="4" stroke={sunStroke} strokeWidth={1.9} />
          <Path
            d="M12 2.5v2.2M12 19.3v2.2M4.7 12H2.5M21.5 12h-2.2M6.8 6.8 5.25 5.25M18.75 18.75 17.2 17.2M17.2 6.8l1.55-1.55M5.25 18.75 6.8 17.2"
            stroke={sunStroke}
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'partly_cloudy':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M14.5 9.6a3.1 3.1 0 0 0-5.4-1.7"
            stroke={sunStroke}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Path
            d="M11.6 3.1v1.7M6.3 5.3l1.2 1.2M16.9 5.3l-1.2 1.2M18.9 9.8h-1.6"
            stroke={sunStroke}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Path
            d="M7.5 19h8.75a3.25 3.25 0 0 0 .45-6.47 4.7 4.7 0 0 0-8.95-.78A3.65 3.65 0 0 0 7.5 19Z"
            stroke={cloudStroke}
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'cloudy':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7.5 18h9.25a3.75 3.75 0 0 0 .52-7.46 5.25 5.25 0 0 0-10.17-.89A4.15 4.15 0 0 0 7.5 18Z"
            stroke={cloudStroke}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'fog':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            stroke={fogStroke}
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M5 17.25h14M7.25 20.25h9.5"
            stroke={fogStroke}
            strokeWidth={1.85}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'drizzle':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7.5 14.25h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 7a3.55 3.55 0 0 0-.5 7.25Z"
            stroke={rainStroke}
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M9.5 17.4 8.9 19M12.6 17.9 12 19.5M15.6 17.4 15 19"
            stroke={rainStroke}
            strokeWidth={1.85}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'rain':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            stroke={rainStroke}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M8.8 17.2 7.8 20.1M12.5 17.2l-1 2.9M16.2 17.2l-1 2.9"
            stroke={rainStroke}
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'snow':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            stroke={rainStroke}
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="8.7" cy="18.2" r="1.15" fill={rainStroke} />
          <Circle cx="12.1" cy="19.8" r="1.15" fill={rainStroke} />
          <Circle cx="15.5" cy="18.2" r="1.15" fill={rainStroke} />
        </Svg>
      );

    case 'storm':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7.5 14h9a3.25 3.25 0 0 0 .42-6.47A4.6 4.6 0 0 0 8 6.75a3.55 3.55 0 0 0-.5 7.25Z"
            stroke={dark ? '#cbd5e1' : '#475569'}
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="m13 13.7-2 3.5h2.4L11.6 21"
            stroke={sunStroke}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
  }
};

interface WeatherRainBadgeProps {
  forecast?: DailyWeatherForecast | null;
  isDarkMode?: boolean;
  size?: 'xs' | 'sm';
  align?: 'left' | 'right';
}

/** Indicador climático minimalista nativo: ícone SVG limpo + probabilidade (%) e volume (mm). */
export const WeatherRainBadge: React.FC<WeatherRainBadgeProps> = ({
  forecast,
  isDarkMode = false,
  size = 'sm',
  align = 'right',
}) => {
  if (!forecast) return null;

  const iconSize = size === 'xs' ? 18 : 22;
  const percentColor = isDarkMode ? '#f1f5f9' : '#0f172a';
  const mmColor = isDarkMode ? '#94a3b8' : '#64748b';
  const mmText = formatPrecipitationMm(forecast.precipitationMm);

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${forecast.label}, ${forecast.rainProbability}% de chuva, ${mmText}`}
      style={styles.container}
    >
      <WeatherIconSvg kind={forecast.kind} size={iconSize} dark={isDarkMode} />
      <View style={[styles.metrics, align === 'right' ? styles.metricsRight : styles.metricsLeft]}>
        <Text
          style={[
            styles.percentText,
            size === 'xs' ? styles.percentXs : styles.percentSm,
            { color: percentColor },
          ]}
        >
          {forecast.rainProbability}%
        </Text>
        <Text
          style={[
            styles.mmText,
            size === 'xs' ? styles.mmXs : styles.mmSm,
            { color: mmColor },
          ]}
        >
          {mmText}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  metrics: {
    gap: 1,
  },
  metricsLeft: {
    alignItems: 'flex-start',
  },
  metricsRight: {
    alignItems: 'flex-end',
  },
  percentText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  percentXs: {
    fontSize: 11,
    lineHeight: 12,
  },
  percentSm: {
    fontSize: 12,
    lineHeight: 14,
  },
  mmText: {
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  mmXs: {
    fontSize: 9,
    lineHeight: 10,
  },
  mmSm: {
    fontSize: 10,
    lineHeight: 12,
  },
});
