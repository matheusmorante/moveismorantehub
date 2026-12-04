type Data = Record<string, any>;

const hasAddress = (address: any): boolean => {
  if (typeof address === 'string') return Boolean(address.trim());
  if (!address || typeof address !== 'object') return false;
  return ['street', 'logradouro', 'rua', 'address', 'number', 'numero', 'neighborhood',
    'bairro', 'city', 'cidade', 'cep', 'formattedAddress', 'mapsUrl', 'googleMapsUrl',
    'mapsLink', 'placeId', 'coords'].some((key) => {
      const value = address[key];
      return Array.isArray(value) ? value.length > 0 : Boolean(String(value ?? '').trim());
    });
};

/** Resolves one selected address without combining fields from different addresses. */
export function resolveOperationAddress(shipping: Data = {}, customer: Data = {}): any {
  const customerAddress = hasAddress(customer?.fullAddress) ? customer.fullAddress : customer?.address;
  const deliveryAddress = hasAddress(shipping?.deliveryAddress) ? shipping.deliveryAddress : shipping?.address || shipping?.deliveryAddress;
  if (shipping?.useCustomerAddress === false) return deliveryAddress;
  if (shipping?.useCustomerAddress === true) return hasAddress(customerAddress) ? customerAddress : deliveryAddress;
  return hasAddress(deliveryAddress) ? deliveryAddress : customerAddress;
}

/** Returns each operation's shipping data for a complete order, or the selected occurrence. */
export function getDetailOperationShippings(order: Data): Array<{
  id: string;
  label?: string;
  shipping: Data;
}> {
  const data = order.order_data || order;
  const shipping = data.shipping || order.shipping || {};
  const appointments = shipping.scheduling?.appointments;
  if (!Array.isArray(appointments) || appointments.length === 0) {
    const occurrence = order.scheduleAppointment;
    return [{
      id: String(occurrence?.appointmentId || 'order'),
      label: occurrence?.total > 1 ? `Operação ${occurrence.index}/${occurrence.total}` : undefined,
      shipping,
    }];
  }

  const firstDelivery = appointments.findIndex((appointment: Data) =>
    (appointment.deliveryMethod || shipping.deliveryMethod || 'delivery') === 'delivery');
  const hasOperationFreight = appointments.some((appointment: Data) => {
    const value = appointment.freightValue;
    return value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
  });

  return appointments.map((appointment: Data, index: number) => {
    const useCustomerAddress = appointment.useCustomerAddress ?? (shipping.useCustomerAddress !== false);
    const legacyAddress = shipping.useCustomerAddress === false ? shipping.deliveryAddress : undefined;
    const deliveryAddress = useCustomerAddress ? undefined : appointment.deliveryAddress || legacyAddress;
    const legacyDistance = !hasOperationFreight && index === firstDelivery ? shipping.distance : undefined;
    return {
      id: String(appointment.id || `appointment-${index + 1}`),
      label: appointments.length > 1 ? `Operação ${index + 1}/${appointments.length}` : undefined,
      shipping: {
        ...shipping,
        deliveryMethod: appointment.deliveryMethod || shipping.deliveryMethod || 'delivery',
        useCustomerAddress,
        deliveryAddress,
        distance: appointment.distance ?? legacyDistance,
        durationMinutes: appointment.durationMinutes,
        scheduling: appointment.scheduling || {},
      },
    };
  });
}
