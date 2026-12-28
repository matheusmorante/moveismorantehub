export { getNeighborhoodCoords, parseCoordinatesFromMapsUrl } from '../mapCoordinates';
export { normalizeUf, parseAddressPrediction } from '../addressParsing';

export { isGoogleQuotaError, loadGoogleMapsApi } from './googleMapsLoader';

export {
  geocodeCache,
  geocodeRequests,
  getGeocodeRequestKey,
  getCachedGeocode,
  seedGeocodeCache,
  clearGeocodeCache,
  normalizeStreetAndNumber,
  buildGeocodeCandidateQueries,
  geocodeAddressUncached,
  geocodeAddress,
  type GeocodeResponse,
} from './addressGeocoding';

export {
  getShippingRouteUrl,
  getCachedRouteViaGoogleMaps,
  calculateRouteViaGoogleMaps,
  autoCalculateRouteDistance,
  clearRouteCache,
  type CalculateRouteOptions,
  type RouteResult,
} from './routeCalculation';

export {
  searchAddressSuggestions,
  fetchPlaceDetails,
  clearPlacesCache,
} from './placesAutocomplete';

export { getAddressByCep } from './cepService';
