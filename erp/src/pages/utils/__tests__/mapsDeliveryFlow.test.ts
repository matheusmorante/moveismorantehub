import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSettings, usageCheck, usageRecord, supabaseFrom, supabaseGetSession } = vi.hoisted(() => ({
  getSettings: vi.fn(),
  usageCheck: vi.fn(),
  usageRecord: vi.fn(),
  supabaseFrom: vi.fn(),
  supabaseGetSession: vi.fn(),
}));

vi.mock('../settingsService', () => ({ getSettings }));
vi.mock('../supabaseConfig', () => ({
  supabase: { from: supabaseFrom, auth: { getSession: supabaseGetSession } },
}));
vi.mock('@/services/apiMonitoring/apiUsageGuard', () => ({ ApiUsageGuard: { check: usageCheck } }));
vi.mock('@/services/apiMonitoring/apiUsageTracker', () => ({
  ApiUsageTracker: { record: usageRecord },
}));

import {
  autoCalculateRouteDistance,
  calculateRouteViaGoogleMaps,
  searchAddressSuggestions,
  fetchPlaceDetails,
  geocodeAddress,
  getAddressByCep,
  clearRouteCache,
  clearPlacesCache,
  clearGeocodeCache,
} from '../maps';
import { calculateFreightByDistance } from '../shippingPricing';

describe('fluxo de endereço e logística com Google Maps', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-google-maps-key');
    clearRouteCache();
    clearPlacesCache();
    clearGeocodeCache();
    getSettings.mockReturnValue({
      googleMapsApiKey: 'test-google-maps-key',
      storeOriginCoords: [-49.17, -25.35],
      freightPerKm: 2,
    });
    usageCheck.mockResolvedValue({ allowed: true });
    supabaseFrom.mockReturnValue({
      select: () => ({ eq: () => ({ single: async () => ({ data: null, error: 'cache miss' }) }) }),
      upsert: async () => ({ error: null }),
    });
  });

  it('não chama o Google quando o endereço está vazio', async () => {
    const onFailure = vi.fn();
    const result = await autoCalculateRouteDistance(
      { street: '', number: '', neighborhood: '', city: '', state: 'PR' },
      onFailure
    );

    expect(result).toBeNull();
    expect(usageCheck).not.toHaveBeenCalled();
    expect(onFailure).toHaveBeenCalledWith(expect.stringContaining('Endereço insuficiente'));
  });

  it('permite tentar novamente a busca depois que o script do Google falha ao carregar', async () => {
    const prediction = {
      description: 'Rua das Flores, Colombo - PR, Brasil',
      place_id: 'place-retry-1',
      types: ['route'],
    };
    const maps = {
      Geocoder: class {},
      importLibrary: vi.fn(async () => ({ Route: { computeRoutes: vi.fn() } })),
      LatLng: class {
        constructor(_lat: number, _lng: number) {}
      },
      places: {
        PlacesServiceStatus: { OK: 'OK' },
        AutocompleteService: class {
          getPlacePredictions(
            _options: unknown,
            callback: (items: unknown[], status: string) => void
          ) {
            callback([prediction], 'OK');
          }
        },
      },
    };
    const scripts: any[] = [];
    (globalThis as any).window = {};
    (globalThis as any).document = {
      querySelector: () => null,
      createElement: () => ({ remove: vi.fn() }),
      head: {
        appendChild: (script: any) => {
          scripts.push(script);
          queueMicrotask(() => {
            if (scripts.length === 1) {
              script.onerror(new Error('network error'));
            } else {
              (globalThis as any).window.google = { maps };
              script.onload();
            }
          });
        },
      },
    };

    await expect(searchAddressSuggestions('Rua das Flores', 'Colombo', 'PR')).resolves.toEqual([]);
    const suggestions = await searchAddressSuggestions('Avenida Brasil', 'Colombo', 'PR');

    expect(scripts).toHaveLength(2);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].place_id).toBe(prediction.place_id);
    delete (globalThis as any).document;
  });

  it('busca sugestões e seleciona o endereço retornado pelo Places', async () => {
    const prediction = {
      description: 'Rua das Flores, Colombo - PR, Brasil',
      place_id: 'place-test-1',
      types: ['route'],
    };
    const maps = {
      Geocoder: class {},
      importLibrary: vi.fn(async () => ({ Route: { computeRoutes: vi.fn() } })),
      places: {
        PlacesServiceStatus: { OK: 'OK' },
        AutocompleteService: class {
          getPlacePredictions(
            _options: unknown,
            callback: (items: unknown[], status: string) => void
          ) {
            callback([prediction], 'OK');
          }
        },
      },
      LatLng: class {
        constructor(_lat: number, _lng: number) {}
      },
    };
    (globalThis as any).window = { google: { maps } };

    const suggestions = await searchAddressSuggestions('Rua das Flores', 'Colombo', 'PR');

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      display_name: prediction.description,
      place_id: prediction.place_id,
    });
    expect(usageRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'google_places',
        status: 'SUCCESS',
      })
    );
  });

  it('geocodifica o destino, calcula rota e estima frete pela tarifa configurada', async () => {
    const maps = {
      places: {},
      Geocoder: class {
        geocode(_request: unknown, callback: (results: unknown[], status: string) => void) {
          callback(
            [
              {
                geometry: { location: { lng: () => -49.2, lat: () => -25.4 } },
              },
            ],
            'OK'
          );
        }
      },
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async (request: any) => {
            expect(request).toMatchObject({
              travelMode: 'DRIVING',
              fields: ['distanceMeters', 'durationMillis', 'path'],
            });
            return {
              routes: [
                {
                  distanceMeters: 12500,
                  durationMillis: 1800000,
                  path: [
                    { lng: -49.17, lat: -25.35 },
                    { lng: -49.2, lat: -25.4 },
                  ],
                },
              ],
            };
          }),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };

    const route = await autoCalculateRouteDistance({
      street: 'Rua das Flores',
      number: '100',
      neighborhood: 'Centro',
      city: 'Colombo',
      state: 'PR',
    });

    expect(route).toMatchObject({
      distanceKm: 12.5,
      durationMinutes: 30,
      destinationCoords: [-49.2, -25.4],
      routeGeoJSON: { type: 'LineString' },
    });
    expect(calculateFreightByDistance(route!.distanceKm)).toBe(25);
    expect(usageRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'google_geocoding',
        status: 'SUCCESS',
      })
    );
    expect(usageRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'google_routes',
        status: 'SUCCESS',
      })
    );
  });

  it('deduplica chamadas simultâneas para o mesmo endereço em uma geocodificação e uma rota', async () => {
    let geocodeCalls = 0;
    let routeCalls = 0;
    const maps = {
      places: {},
      Geocoder: class {
        geocode(_request: unknown, callback: (results: unknown[], status: string) => void) {
          geocodeCalls += 1;
          setTimeout(
            () =>
              callback(
                [{ geometry: { location: { lng: () => -50.2, lat: () => -24.2 } } }],
                'OK'
              ),
            0
          );
        }
      },
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async () => {
            routeCalls += 1;
            await new Promise((resolve) => setTimeout(resolve, 0));
            return {
              routes: [
                {
                  distanceMeters: 8400,
                  durationMillis: 1200000,
                  path: [
                    { lng: -50.1, lat: -24.1 },
                    { lng: -50.2, lat: -24.2 },
                  ],
                },
              ],
            };
          }),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };
    getSettings.mockReturnValue({
      googleMapsApiKey: 'test-google-maps-key',
      storeOriginCoords: [-50.1, -24.1],
      freightPerKm: 2,
    });

    const address = {
      street: 'Rua de teste concorrente',
      number: '909',
      neighborhood: 'Centro de teste',
      city: 'Cidade de teste',
      state: 'PR',
    };
    const [firstResult, secondResult] = await Promise.all([
      autoCalculateRouteDistance(address),
      autoCalculateRouteDistance(address),
    ]);

    expect(firstResult).toEqual(secondResult);
    expect(firstResult?.distanceKm).toBe(8.4);
    expect(geocodeCalls).toBe(1);
    expect(routeCalls).toBe(1);
    expect(usageCheck).toHaveBeenCalledTimes(2);
    expect(usageRecord).toHaveBeenCalledTimes(2);
  });

  it('prioriza coordenadas diretas no endereço sem acionar geocodificação textual', async () => {
    let geocodeCalled = false;
    const maps = {
      places: {},
      Geocoder: class {
        geocode() {
          geocodeCalled = true;
        }
      },
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async () => ({
            routes: [
              {
                distanceMeters: 6200,
                durationMillis: 600000,
                path: [
                  { lng: -49.17, lat: -25.35 },
                  { lng: -49.25, lat: -25.42 },
                ],
              },
            ],
          })),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };

    const addressWithCoords = {
      street: 'Rua Preservada do Autocomplete',
      number: '120',
      neighborhood: 'Bairro Teste',
      city: 'Colombo',
      state: 'PR',
      coords: [-49.25, -25.42] as [number, number],
    };

    const result = await autoCalculateRouteDistance(addressWithCoords);

    expect(result).not.toBeNull();
    expect(result?.distanceKm).toBe(6.2);
    expect(result?.destinationCoords).toEqual([-49.25, -25.42]);
    expect(geocodeCalled).toBe(false);
  });

  it('busca a rua pelo endereço principal sem incluir bairro informal na consulta', async () => {
    const executedQueries: string[] = [];
    const maps = {
      places: {},
      Geocoder: class {
        geocode(req: any, callback: (results: unknown[], status: string) => void) {
          executedQueries.push(req.address);
          callback(
            [{ geometry: { location: { lng: () => -49.21, lat: () => -25.38 } } }],
            'OK'
          );
        }
      },
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async () => ({
            routes: [
              {
                distanceMeters: 7500,
                durationMillis: 700000,
                path: [
                  { lng: -49.17, lat: -25.35 },
                  { lng: -49.21, lat: -25.38 },
                ],
              },
            ],
          })),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };

    const addressWithInformalNeighborhood = {
      street: 'Rua das Camélias',
      number: '45',
      neighborhood: 'Loteamento Não Oficial',
      city: 'Colombo',
      state: 'PR',
    };

    const result = await autoCalculateRouteDistance(addressWithInformalNeighborhood);

    expect(result).not.toBeNull();
    expect(result?.distanceKm).toBe(7.5);
    expect(executedQueries).toHaveLength(1);
    expect(executedQueries[0]).not.toContain('Loteamento Não Oficial');
    expect(executedQueries[0]).toContain('45');
  });

  it('normaliza o logradouro para não duplicar o número quando já contido no nome da via', async () => {
    const executedQueries: string[] = [];
    const maps = {
      places: {},
      Geocoder: class {
        geocode(req: any, callback: (results: unknown[], status: string) => void) {
          executedQueries.push(req.address);
          callback(
            [{ geometry: { location: { lng: () => -49.22, lat: () => -25.39 } } }],
            'OK'
          );
        }
      },
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async () => ({
            routes: [
              {
                distanceMeters: 5000,
                durationMillis: 500000,
                path: [
                  { lng: -49.17, lat: -25.35 },
                  { lng: -49.22, lat: -25.39 },
                ],
              },
            ],
          })),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };

    const addressWithDuplicateNumber = {
      street: 'Rua Presidente Faria, 150',
      number: '150',
      neighborhood: 'Centro',
      city: 'Curitiba',
      state: 'PR',
    };

    const result = await autoCalculateRouteDistance(addressWithDuplicateNumber);

    expect(result).not.toBeNull();
    expect(executedQueries.length).toBeGreaterThan(0);
    // Não deve conter '150, 150'
    expect(executedQueries[0]).not.toContain('150, 150');
    expect(executedQueries[0]).toContain('Rua Presidente Faria, 150');
  });

  it('armazena a rota em cache por 24h e evita chamadas repetidas à Routes API para o mesmo destino', async () => {
    let computeRoutesCalls = 0;
    const maps = {
      places: {},
      Geocoder: class {
        geocode(_req: any, callback: (results: unknown[], status: string) => void) {
          callback(
            [{ geometry: { location: { lng: () => -49.30, lat: () => -25.40 } } }],
            'OK'
          );
        }
      },
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async () => {
            computeRoutesCalls += 1;
            return {
              routes: [
                {
                  distanceMeters: 10000,
                  durationMillis: 1200000,
                  path: [
                    { lng: -49.17, lat: -25.35 },
                    { lng: -49.30, lat: -25.40 },
                  ],
                },
              ],
            };
          }),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };

    const address = {
      street: 'Rua de Teste Cache',
      number: '123',
      neighborhood: 'Bairro',
      city: 'Curitiba',
      state: 'PR',
      coords: [-49.30, -25.40] as [number, number],
    };

    // Primeira chamada: deve chamar computeRoutes
    const firstResult = await autoCalculateRouteDistance(address);
    expect(firstResult).not.toBeNull();
    expect(computeRoutesCalls).toBe(1);

    // Segunda chamada sequencial com o mesmo destino: DEVE vir do cache sem nova chamada à Routes API
    const secondResult = await autoCalculateRouteDistance(address);
    expect(secondResult).not.toBeNull();
    expect(secondResult?.distanceKm).toBe(10);
    expect(computeRoutesCalls).toBe(1);
  });

  it('fecha sessão do autocomplete via PlacesService.getDetails com campos mínimos e alimenta o cache de geocodificação sem ", Brasil"', async () => {
    const receivedTokens: unknown[] = [];
    const receivedDetailRequests: any[] = [];
    let geocodeCalls = 0;

    class MockSessionToken {
      id = Math.random();
    }

    const maps = {
      Geocoder: class {
        geocode() {
          geocodeCalls += 1;
        }
      },
      importLibrary: vi.fn(async () => ({ Route: { computeRoutes: vi.fn() } })),
      LatLng: class {
        constructor(_lat: number, _lng: number) {}
      },
      places: {
        PlacesServiceStatus: { OK: 'OK' },
        AutocompleteSessionToken: MockSessionToken,
        AutocompleteService: class {
          getPlacePredictions(req: any, cb: (items: unknown[], status: string) => void) {
            receivedTokens.push(req.sessionToken);
            cb(
              [{ description: 'Rua São José, Colombo - PR', place_id: 'place-session-1', types: ['route'] }],
              'OK'
            );
          }
        },
        PlacesService: class {
          getDetails(req: any, cb: (place: unknown, status: string) => void) {
            receivedDetailRequests.push(req);
            cb(
              {
                formatted_address: 'Rua São José, 50 - Centro, Colombo - PR, 83400-000, Brasil',
                geometry: { location: { lng: () => -49.18, lat: () => -25.33 } },
                address_components: [
                  { long_name: 'Rua São José', short_name: 'R. São José', types: ['route'] },
                  { long_name: '50', short_name: '50', types: ['street_number'] },
                  { long_name: 'Centro', short_name: 'Centro', types: ['sublocality_level_1'] },
                  { long_name: 'Colombo', short_name: 'Colombo', types: ['administrative_area_level_2'] },
                  { long_name: 'Paraná', short_name: 'PR', types: ['administrative_area_level_1'] },
                  { long_name: '83400-000', short_name: '83400-000', types: ['postal_code'] },
                ],
              },
              'OK'
            );
          }
        },
      },
    };
    (globalThis as any).window = { google: { maps } };
    (globalThis as any).document = { createElement: () => ({}) };

    await searchAddressSuggestions('Rua São José', 'Colombo', 'PR');
    // Não deve consultar tabela inexistente address_cache no Supabase
    expect(supabaseFrom).not.toHaveBeenCalled();

    const details = await fetchPlaceDetails('place-session-1');
    expect(details?.coords).toEqual([-49.18, -25.33]);
    expect(receivedDetailRequests).toHaveLength(1);
    expect(receivedDetailRequests[0].sessionToken).toBe(receivedTokens[0]);
    expect(receivedDetailRequests[0].fields).toEqual(['address_components', 'formatted_address', 'geometry']);

    // Geocodificar o mesmo endereço logo em seguida deve acertar o cache sem chamar Geocoder!
    const geoResult = await geocodeAddress({
      street: 'Rua Sao Jose',
      number: '50',
      city: 'Colombo',
      state: 'PR',
    });
    expect(geoResult?.coords).toEqual([-49.18, -25.33]);
    expect(geocodeCalls).toBe(0);

    delete (globalThis as any).document;
  });

  it('usa TRAFFIC_UNAWARE e omite path quando includePath=false', async () => {
    const capturedRequests: any[] = [];
    const maps = {
      places: {},
      Geocoder: class {},
      importLibrary: vi.fn(async () => ({
        Route: {
          computeRoutes: vi.fn(async (req: any) => {
            capturedRequests.push(req);
            return { routes: [{ distanceMeters: 4300, durationMillis: 480000 }] };
          }),
        },
      })),
    };
    (globalThis as any).window = { google: { maps } };

    const result = await calculateRouteViaGoogleMaps([-49.17, -25.35], [-49.21, -25.37], undefined, {
      includePath: false,
    });

    expect(result).toEqual({ distanceKm: 4.3, durationMinutes: 8, geometry: null });
    expect(capturedRequests[0]).toMatchObject({
      travelMode: 'DRIVING',
      routingPreference: 'TRAFFIC_UNAWARE',
      fields: ['distanceMeters', 'durationMillis'],
    });
  });

  it('armazena consulta de CEP em cache e evita requisições duplicadas à BrasilAPI', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ cep: '83401000', street: 'Rua Teste', neighborhood: 'Centro', city: 'Colombo', state: 'PR' }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const first = await getAddressByCep('83401-000');
    const second = await getAddressByCep('83401000');

    expect(first.street).toBe('Rua Teste');
    expect(second.street).toBe('Rua Teste');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('memoriza preferência pelo proxy /api/google-routes após PERMISSION_DENIED no SDK JS', async () => {
    supabaseGetSession.mockResolvedValue({
      data: { session: { access_token: 'test-token' } },
      error: null,
    });
    const computeRoutesMock = vi.fn().mockRejectedValue(new Error('PERMISSION_DENIED'));
    const maps = {
      places: {},
      Geocoder: class {},
      importLibrary: vi.fn(async () => ({ Route: { computeRoutes: computeRoutesMock } })),
    };
    (globalThis as any).window = { google: { maps } };

    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        routes: [{ distanceMeters: 5200, duration: '600s' }],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    // 1) Primeiro destino: tenta SDK, recebe PERMISSION_DENIED e usa proxy com sucesso
    const first = await calculateRouteViaGoogleMaps([-49.17, -25.35], [-49.21, -25.37], undefined, {
      includePath: false,
    });
    expect(first).toEqual({ distanceKm: 5.2, durationMinutes: 10, geometry: null });
    expect(computeRoutesMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 2) Segundo destino diferente: vai direto ao proxy sem repetir erro PERMISSION_DENIED no SDK
    const second = await calculateRouteViaGoogleMaps([-49.17, -25.35], [-49.25, -25.41], undefined, {
      includePath: false,
    });
    expect(second).toEqual({ distanceKm: 5.2, durationMinutes: 10, geometry: null });
    expect(computeRoutesMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });
});
