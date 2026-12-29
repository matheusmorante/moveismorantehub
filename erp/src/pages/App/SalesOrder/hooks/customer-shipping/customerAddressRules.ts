import FullAddress from '@/pages/types/fullAddress.type';
import CustomerData from '@/pages/types/customerData.type';
import type Shipping from '@/pages/types/Shipping.type';
import type { RouteResult } from '@/pages/utils/maps';
import {
  getOperationsFreightTotal,
  getPrimaryOperationDistance,
} from '../../ShippingComponents/operationFreight';

const isCustomerDeliveryOperation = (
  appointment: NonNullable<Shipping['scheduling']['appointments']>[number],
  defaultDeliveryMethod: Shipping['deliveryMethod'],
): boolean =>
  (appointment.deliveryMethod || defaultDeliveryMethod) === 'delivery' &&
  appointment.useCustomerAddress !== false;

export function hasCustomerDeliveryOperation(shipping: Shipping): boolean {
  const appointments = shipping.scheduling.appointments;
  if (!appointments?.length) return false;
  return appointments.some((appointment) =>
    isCustomerDeliveryOperation(appointment, shipping.deliveryMethod),
  );
}

/** Limpa distância e rota cacheadas das entregas que dependem do endereço do cliente. */
export function clearRouteFromCustomerDeliveryShipping(shipping: Shipping): Shipping {
  const appointments = shipping.scheduling.appointments;
  const hasAppointments = Boolean(appointments?.length);
  const nextAppointments = hasAppointments
    ? appointments!.map((appointment) =>
        isCustomerDeliveryOperation(appointment, shipping.deliveryMethod)
          ? {
              ...appointment,
              distance: undefined,
              durationMinutes: undefined,
              destinationCoords: undefined,
              routeGeoJSON: undefined,
            }
          : appointment,
      )
    : undefined;
  const shouldClearOrderRoute = hasAppointments
    ? appointments!.some((appointment) =>
        isCustomerDeliveryOperation(appointment, shipping.deliveryMethod),
      )
    : shipping.deliveryMethod === 'delivery' && shipping.useCustomerAddress !== false;

  if (!shouldClearOrderRoute) return shipping;

  return {
    ...shipping,
    distance: hasAppointments && nextAppointments
      ? getPrimaryOperationDistance(nextAppointments, shipping.deliveryMethod)
      : undefined,
    durationMinutes: undefined,
    destinationCoords: undefined,
    routeGeoJSON: undefined,
    ...(hasAppointments && nextAppointments
      ? {
          scheduling: {
            ...shipping.scheduling,
            appointments: nextAppointments,
          },
        }
      : {}),
  };
}

/** Aplica a rota e o frete calculados em todas as entregas que usam o endereço do cliente. */
export function applyRouteToCustomerDeliveryShipping(
  shipping: Shipping,
  route: RouteResult,
  freight: number,
): Shipping {
  const appointments = shipping.scheduling.appointments;
  if (!appointments?.length) {
    return shipping.deliveryMethod === 'delivery' && shipping.useCustomerAddress !== false
      ? {
          ...shipping,
          distance: route.distanceKm,
          value: freight,
          autoCalculateValue: true,
          durationMinutes: route.durationMinutes,
          destinationCoords: route.destinationCoords,
          routeGeoJSON: route.routeGeoJSON,
        }
      : shipping;
  }

  let updatedAny = false;
  const nextAppointments = appointments.map((appointment) => {
    if (!isCustomerDeliveryOperation(appointment, shipping.deliveryMethod)) {
      return appointment;
    }
    updatedAny = true;
    return {
      ...appointment,
      distance: route.distanceKm,
      freightValue: freight,
      durationMinutes: route.durationMinutes,
      destinationCoords: route.destinationCoords,
      routeGeoJSON: route.routeGeoJSON,
    };
  });

  if (!updatedAny) return shipping;

  return {
    ...shipping,
    value: getOperationsFreightTotal(nextAppointments, shipping.deliveryMethod),
    distance: getPrimaryOperationDistance(nextAppointments, shipping.deliveryMethod),
    autoCalculateValue: true,
    scheduling: {
      ...shipping.scheduling,
      appointments: nextAppointments,
    },
  };
}

/**
 * Verifica se um endereço possui dados mínimos preenchidos (rua, cidade, cep ou bairro).
 */
export function hasInformedAddress(address?: FullAddress | null): boolean {
  if (!address) return false;
  return Boolean(
    address.street?.trim() ||
    address.city?.trim() ||
    address.cep?.trim() ||
    address.neighborhood?.trim()
  );
}

/**
 * Verifica se o cliente está explicitamente marcado como "Não informar endereço".
 * Suporta tanto o campo top-level `noAddress` quanto a flag legada em `fullAddress.noAddress`.
 */
export function isCustomerNoAddress(customer?: CustomerData | null): boolean {
  if (!customer) return false;
  return Boolean(
    customer.noAddress ||
    (customer.fullAddress as unknown as { noAddress?: boolean } | undefined)?.noAddress
  );
}

/**
 * Determina se o toggle "Usar o mesmo endereço do cliente?" deve ser automaticamente
 * ativado com base no cadastro do cliente.
 */
export function computeCustomerAutoUseCustomerAddress(customer?: CustomerData | null): boolean {
  if (!customer) return false;
  return !isCustomerNoAddress(customer) && hasInformedAddress(customer.fullAddress);
}

/**
 * Resolve o valor inicial de useCustomerAddress ao carregar ou inicializar um pedido.
 * Se houver uma preferência salva (boolean explícito), ela é preservada.
 * Caso contrário, computa a partir do cadastro do cliente ou usa fallback (true).
 */
export function resolveInitialUseCustomerAddress(
  customer?: CustomerData | null,
  explicitSavedPreference?: boolean | null
): boolean {
  if (typeof explicitSavedPreference === 'boolean') {
    return explicitSavedPreference;
  }
  if (customer) {
    return computeCustomerAutoUseCustomerAddress(customer);
  }
  return true;
}

/**
 * Detecta alterações relevantes na vinculação do cliente ou no seu endereço,
 * para fins de sincronização de rota e de useCustomerAddress.
 */
export function detectCustomerLinkingChange(params: {
  nextCustomer: CustomerData;
  currentCustomer: CustomerData;
}): {
  isCustomerLinked: boolean;
  isLinkingCustomer: boolean;
  addressChanged: boolean;
  customerChanged: boolean;
  noAddressChanged: boolean;
} {
  const { nextCustomer, currentCustomer } = params;

  const addressChanged =
    JSON.stringify(nextCustomer.fullAddress || {}) !==
    JSON.stringify(currentCustomer.fullAddress || {});

  const customerChanged =
    nextCustomer.id !== currentCustomer.id ||
    nextCustomer.fullName !== currentCustomer.fullName;

  const noAddressChanged =
    Boolean(isCustomerNoAddress(nextCustomer)) !==
    Boolean(isCustomerNoAddress(currentCustomer));

  const isCustomerLinked = Boolean(nextCustomer.id || nextCustomer.fullName?.trim());

  const isLinkingCustomer = Boolean(
    customerChanged ||
    (isCustomerLinked && (addressChanged || noAddressChanged))
  );

  return {
    isCustomerLinked,
    isLinkingCustomer,
    addressChanged,
    customerChanged,
    noAddressChanged,
  };
}
