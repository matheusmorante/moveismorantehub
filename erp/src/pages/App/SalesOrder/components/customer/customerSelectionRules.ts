import type CustomerData from '@/pages/types/customerData.type';
import type FullAddress from '@/pages/types/fullAddress.type';
import type Person from '@/pages/types/person.type';
import { toTitleCase } from '@/pages/utils/shared/formatters';

type CustomerIdentity = {
  id?: string | null;
  fullName?: string | null;
};

export const FINAL_CONSUMER_NAME = 'Consumidor Final';

export const EMPTY_CUSTOMER_ADDRESS: FullAddress = {
  cep: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  observation: '',
};

export const mapPersonToCustomerData = (customer: Person): CustomerData => {
  const formattedName = toTitleCase(customer.fullName || customer.tradeName || '');
  const legacyNoAddress = Boolean(
    (customer.fullAddress as unknown as { noAddress?: boolean } | undefined)?.noAddress
  );
  return {
    id: customer.id,
    fullName: formattedName,
    phone: customer.phone || '',
    phoneContactName: customer.phoneContactName,
    noPhone: customer.noPhone || false,
    noAddress: customer.noAddress || legacyNoAddress,
    fullAddress: customer.fullAddress ? { ...customer.fullAddress } : { ...EMPTY_CUSTOMER_ADDRESS },
    additionalContacts: customer.additionalContacts || [],
  };
};

export const isFinalConsumerSelection = (
  customerData: CustomerIdentity | null | undefined
): boolean =>
  !customerData?.id &&
  customerData?.fullName?.trim().toLowerCase() === FINAL_CONSUMER_NAME.toLowerCase();

export const canCustomerAccessLogistics = (
  customerData: CustomerIdentity | null | undefined
): boolean => Boolean(customerData?.id) || isFinalConsumerSelection(customerData);
