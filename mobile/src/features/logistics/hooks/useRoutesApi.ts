import { useState, useEffect, useRef } from 'react';
import { computeRoute, RouteComputationResult } from '../services/googleRoutesService';
import { DriverCoordinates } from '../../../services/logistics/locationService';

interface Props {
  origin: DriverCoordinates | null;
  destination: { latitude: number; longitude: number } | null;
  enabled?: boolean;
}

export function useRoutesApi({ origin, destination, enabled = true }: Props) {
  const [route, setRoute] = useState<RouteComputationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const coordinatesRef = useRef({ origin, destination });
  const lastFetchedRef = useRef<{ destKey: string; timestamp: number }>({ destKey: '', timestamp: 0 });
  const destinationKey = destination ? `${destination.latitude.toFixed(4)},${destination.longitude.toFixed(4)}` : '';
  const routeKey = enabled && origin && destination
    ? `${origin.latitude.toFixed(3)},${origin.longitude.toFixed(3)}->${destinationKey}`
    : null;

  useEffect(() => {
    coordinatesRef.current = { origin, destination };
  }, [origin, destination]);

  useEffect(() => {
    if (!routeKey) {
      setRoute(null);
      setLoading(false);
      return;
    }

    let active = true;

    const run = async () => {
      const { origin, destination } = coordinatesRef.current;
      if (!origin || !destination) return;
      setLoading(true);
      try {
        lastFetchedRef.current = { destKey: destinationKey, timestamp: Date.now() };
        const res = await computeRoute(origin, destination);
        if (active) setRoute(res);
      } catch {
        if (active) setRoute(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    const sameDestination = lastFetchedRef.current.destKey === destinationKey;
    const elapsedSinceLastFetch = Date.now() - lastFetchedRef.current.timestamp;
    const minIntervalMs = 120_000;
    const delayMs = sameDestination && elapsedSinceLastFetch < minIntervalMs
      ? minIntervalMs - elapsedSinceLastFetch
      : 1_500;
    const timer = setTimeout(run, delayMs);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [routeKey, destinationKey]);

  return {
    route,
    polylineCoords: route?.coordinates || [],
    distanceKm: route?.distanceKm,
    durationMin: route?.durationMinutes,
    loading,
  };
}
