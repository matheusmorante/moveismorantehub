import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type CustomerData from '@/pages/types/customerData.type';
import type Shipping from '@/pages/types/Shipping.type';
import type { RouteResult } from '@/pages/utils/maps';
import type { ValidationErrors } from '@/pages/utils/sales/validations';
import {
  applyRouteToCustomerDeliveryShipping,
  clearRouteFromCustomerDeliveryShipping,
  computeCustomerAutoUseCustomerAddress,
  detectCustomerLinkingChange,
  hasCustomerDeliveryOperation,
  isCustomerNoAddress,
} from './customerAddressRules';
import type { DistanceCalculationOptions } from './useOrderDistanceCalculator';

interface UseOrderCustomerSelectionParams {
  customerData: CustomerData;
  shipping: Shipping;
  setCustomerData: Dispatch<SetStateAction<CustomerData>>;
  setShipping: Dispatch<SetStateAction<Shipping>>;
  setErrors: Dispatch<SetStateAction<ValidationErrors>>;
  handleAutoCalculateDistance: (
    customAddress?: unknown,
    options?: DistanceCalculationOptions,
  ) => Promise<void>;
}

export function useOrderCustomerSelection({
  customerData,
  shipping,
  setCustomerData,
  setShipping,
  setErrors,
  handleAutoCalculateDistance,
}: UseOrderCustomerSelectionParams) {
  return useCallback(
    (value: SetStateAction<CustomerData>) => {
      const nextCustomer = typeof value === 'function' ? value(customerData) : value;
      const { isCustomerLinked, isLinkingCustomer, addressChanged, customerChanged, noAddressChanged } =
        detectCustomerLinkingChange({
          nextCustomer,
          currentCustomer: customerData,
        });
      setCustomerData(nextCustomer);

      const shouldRefreshShipping = customerChanged || addressChanged || noAddressChanged;
      let nextUseCustomerAddress = shipping.useCustomerAddress;
      if (isLinkingCustomer && isCustomerLinked) {
        nextUseCustomerAddress = computeCustomerAutoUseCustomerAddress(nextCustomer);
      }

      if ((isLinkingCustomer && isCustomerLinked) || shouldRefreshShipping) {
        setShipping((previous) => {
          const updated = isLinkingCustomer && isCustomerLinked
            ? {
                ...previous,
                useCustomerAddress: nextUseCustomerAddress,
                noAddress:
                  previous.deliveryMethod === 'delivery' && nextUseCustomerAddress
                    ? false
                    : previous.noAddress,
              }
            : previous;
          return shouldRefreshShipping
            ? clearRouteFromCustomerDeliveryShipping(updated)
            : updated;
        });
      }

      const address = nextCustomer.fullAddress;
      const hasLocation = Boolean(
        (address?.street?.trim() && address?.city?.trim()) ||
          address?.mapsUrl?.trim() ||
          address?.googleMapsUrl?.trim() ||
          address?.mapsLink?.trim() ||
          (Array.isArray(address?.coords) && address.coords.length === 2) ||
          address?.placeId?.trim(),
      );
      const routeAddress = hasLocation ? address : null;
      const hasOpCustomerDelivery = hasCustomerDeliveryOperation(shipping);
      const hasOrderCustomerDelivery =
        !shipping.scheduling.appointments?.length &&
        shipping.deliveryMethod === 'delivery' &&
        nextUseCustomerAddress !== false;

      if (
        shouldRefreshShipping &&
        nextCustomer.id &&
        routeAddress &&
        !isCustomerNoAddress(nextCustomer) &&
        (hasOpCustomerDelivery || hasOrderCustomerDelivery)
      ) {
        void handleAutoCalculateDistance(routeAddress, {
          silentSuccess: true,
          ...(hasOpCustomerDelivery
            ? {
                onCalculated: (route: RouteResult, freight: number) => {
                  setShipping((previous) =>
                    applyRouteToCustomerDeliveryShipping(previous, route, freight),
                  );
                },
              }
            : {}),
        });
      }
      setErrors((previous) => {
        const next = { ...previous };
        Object.keys(next).forEach((key) => {
          if (key.startsWith('customer_')) delete next[key];
        });
        return next;
      });
    },
    [
      customerData,
      handleAutoCalculateDistance,
      setCustomerData,
      setErrors,
      setShipping,
      shipping,
    ],
  );
}
