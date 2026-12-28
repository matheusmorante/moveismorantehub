import React, { useEffect, useRef, useState, useMemo } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getSettings } from '@/pages/utils/settingsService';
import {
  buildGeocodeCandidateQueries,
  geocodeAddress,
  getCachedGeocode,
  normalizeStreetAndNumber,
  parseCoordinatesFromMapsUrl,
} from '@/pages/utils/maps';

const VERIFICATION_GEOCODE_DEBOUNCE_MS = 1800;

interface AddressVerificationMapProps {
  address: {
    street: string;
    number: string;
    neighborhood: string;
    city: string;
    state?: string;
    cep?: string;
    complement?: string;
    observation?: string;
    mapsUrl?: string;
    googleMapsUrl?: string;
    mapsLink?: string;
    coords?: [number, number];
    placeId?: string;
  };
  coords?: [number, number];
  placeId?: string;
}

const AddressVerificationMap = ({ address, coords: addressCoords, placeId: addressPlaceId }: AddressVerificationMapProps) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const lastGeocodedKeyRef = useRef<string>('');
  const { street, number, neighborhood, city, state } = address;
  const directCoords = addressCoords || address.coords;
  const directLng = Array.isArray(directCoords) ? Number(directCoords[0]) : NaN;
  const directLat = Array.isArray(directCoords) ? Number(directCoords[1]) : NaN;
  const hasDirectCoords =
    Array.isArray(directCoords) &&
    directCoords.length === 2 &&
    Number.isFinite(directLng) &&
    Number.isFinite(directLat) &&
    (directLng !== 0 || directLat !== 0);
  const placeId = addressPlaceId || address.placeId;
  const mapsUrl = address.mapsUrl || address.googleMapsUrl || address.mapsLink || '';

  const settings = getSettings();
  const originLongitude = settings.storeOriginCoords?.[0] ?? -49.16948;
  const originLatitude = settings.storeOriginCoords?.[1] ?? -25.35205;
  const storeOrigin = useMemo(
    () => [originLongitude, originLatitude] as [number, number],
    [originLongitude, originLatitude]
  );

  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [isPrecision, setIsPrecision] = useState(true);
  const [loading, setLoading] = useState(false);
  const [webGlError, setWebGlError] = useState(false);
  // Geocodifica para posicionar o marcador. Prioriza coordenadas diretas, URL do Maps e cache local
  // antes de disparar Geocoding API com debounce amplo para não gastar chamadas a cada dígito do número.
  useEffect(() => {
    // 1. Coordenadas exatas já resolvidas (autocomplete ou GPS) -> 0 chamadas de API
    if (hasDirectCoords) {
      lastGeocodedKeyRef.current = `coords:${directLng},${directLat}`;
      setCoords([directLng, directLat]);
      setIsPrecision(true);
      setLoading(false);
      return;
    }

    // 2. Link do Google Maps com coordenadas -> extração local, 0 chamadas de API
    if (mapsUrl) {
      const parsed = parseCoordinatesFromMapsUrl(mapsUrl);
      if (parsed) {
        lastGeocodedKeyRef.current = `url:${parsed.longitude},${parsed.latitude}`;
        setCoords([parsed.longitude, parsed.latitude]);
        setIsPrecision(true);
        setLoading(false);
        return;
      }
    }

    const trimmedStreet = String(street || '').trim();
    const trimmedCity = String(city || '').trim();
    const trimmedNumber = String(number || '').trim();
    const trimmedState = String(state || 'PR').trim();

    if (trimmedStreet.length < 3 || trimmedCity.length < 2) {
      lastGeocodedKeyRef.current = '';
      setCoords(null);
      setIsPrecision(false);
      setLoading(false);
      return;
    }

    // 3. Consulta instantânea ao cache local de geocodificação -> 0 chamadas de API
    const { cleanStreet, cleanNumber } = normalizeStreetAndNumber(trimmedStreet, trimmedNumber);
    const candidateQueries = buildGeocodeCandidateQueries({
      cleanStreet,
      cleanNumber,
      city: trimmedCity,
      state: trimmedState,
    });
    const cached =
      (placeId ? getCachedGeocode(`placeid:${placeId}`) : undefined) ||
      candidateQueries.map((q) => getCachedGeocode(q)).find(Boolean);
    const lookupKey = `${placeId || ''}|${cleanStreet}|${cleanNumber}|${trimmedCity}|${trimmedState}`.toLowerCase();

    if (cached) {
      lastGeocodedKeyRef.current = lookupKey;
      setCoords(cached.coords);
      setIsPrecision(cached.isPrecision);
      setLoading(false);
      return;
    }

    if (lastGeocodedKeyRef.current === lookupKey) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try {
        const geoResult = await geocodeAddress({
          street: trimmedStreet,
          number: trimmedNumber,
          city: trimmedCity,
          state: trimmedState,
          placeId,
          mapsUrl,
        });
        if (cancelled) return;
        lastGeocodedKeyRef.current = lookupKey;
        if (geoResult) {
          setCoords(geoResult.coords);
          setIsPrecision(geoResult.isPrecision);
        } else {
          setCoords(null);
          setIsPrecision(false);
        }
      } catch (e) {
        if (!cancelled) console.error('Erro na verificação de endereço via Google Maps:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, VERIFICATION_GEOCODE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [street, number, city, state, hasDirectCoords, directLng, directLat, placeId, mapsUrl]);

  // Map initialization
  useEffect(() => {
    if (!mapContainer.current || webGlError) return;

    if (!map.current) {
      try {
        map.current = new maplibregl.Map({
          container: mapContainer.current,
          style: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
          center: [storeOrigin[0], storeOrigin[1]],
          zoom: 12,
          attributionControl: false,
        });

        map.current.on('load', () => {
          if (!map.current) return;
          // Store marker
          new maplibregl.Marker({ color: '#2563eb' })
            .setLngLat([storeOrigin[0], storeOrigin[1]])
            .addTo(map.current);
        });
      } catch (e) {
        console.warn('[AddressVerificationMap] WebGL context creation failed:', e);
        setWebGlError(true);
        return;
      }
    }

    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [storeOrigin, webGlError]);

  // Update dynamic marker and view
  useEffect(() => {
    if (!map.current || !coords) {
      if (marker.current) {
        marker.current.remove();
        marker.current = null;
      }
      return;
    }

    if (!marker.current) {
      marker.current = new maplibregl.Marker({ color: '#ef4444' })
        .setLngLat(coords)
        .addTo(map.current);
    } else {
      marker.current.setLngLat(coords);
    }

    // Fit bounds
    const bounds = new maplibregl.LngLatBounds()
      .extend([storeOrigin[0], storeOrigin[1]])
      .extend(coords);

    map.current.fitBounds(bounds, { padding: 50, maxZoom: 15 });
  }, [coords, storeOrigin]);

  return (
    <div className="relative w-full h-[200px] md:h-[250px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-inner group">
      {webGlError ? (
        <div className="w-full h-full bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center gap-2 text-center px-4">
          <i className="bi bi-map text-2xl text-slate-400 dark:text-slate-500" />
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Mapa indisponível neste ambiente
          </p>
          {street && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {[street, number, neighborhood, city].filter(Boolean).join(', ')}
            </p>
          )}
        </div>
      ) : (
        <>
          <div ref={mapContainer} className="w-full h-full" />

          {loading && (
            <div className="absolute inset-0 bg-white/40 dark:bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center z-10">
              <div className="w-6 h-6 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {(!isPrecision || !coords) && !loading && street && (
            <div className="absolute top-3 left-3 right-3 bg-red-500 text-white px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest text-center shadow-lg animate-fade-in z-10">
              <i className="bi bi-exclamation-triangle-fill mr-2" />
              {!coords ? 'Endereço não localizado' : 'Rua não encontrada - Marcador no Bairro/Cidade'}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AddressVerificationMap;
