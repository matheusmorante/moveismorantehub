import { z } from 'zod';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import { splitCustomerContacts } from '../../../../../shared-utils/people/customerContacts';
import {
  createPersonFormSchema,
  type PersonRequiredFields,
} from '../../../../../shared-utils/people/personDomainValidation';
import { supabase } from '../../../services/supabaseClient';

export const createCustomerRegistrationSchema = (requiredFields: PersonRequiredFields) =>
  createPersonFormSchema('customers', requiredFields, {
    useCustomerContactList: true,
    requirePhoneConfirmation: true,
  }).strip().required({ contacts: true });

export type CustomerRegistrationInput = z.input<ReturnType<typeof createCustomerRegistrationSchema>>;
export type CustomerRegistrationValues = z.output<ReturnType<typeof createCustomerRegistrationSchema>>;

const customerRequiredFieldsSchema = z.object({
  cpfCnpj: z.boolean().optional(),
  rgIe: z.boolean().optional(),
  email: z.boolean().optional(),
});

export async function fetchCustomerRequiredFields(signal: AbortSignal): Promise<PersonRequiredFields> {
  const { data, error } = await withAbortTimeout(
    supabase.from('settings')
      .select('customer:data->requiredFields->customer')
      .eq('id', 'app')
      .maybeSingle(),
    'Configuração do cadastro de clientes',
    10_000,
    signal,
  );
  if (error) throw error;
  return { customer: customerRequiredFieldsSchema.parse(data?.customer ?? {}) };
}

export function buildCustomerInsert(id: string, values: CustomerRegistrationValues) {
  const { phone, phoneContactName, additionalContacts } = splitCustomerContacts(
    values.contacts,
    values.noPhone,
  );
  return {
    id,
    person_type: 'customers',
    person_type_pf_pj: values.personType,
    full_name: values.fullName?.trim(),
    cpf_cnpj: values.cpfCnpj?.trim() || '',
    email: values.email?.trim() || '',
    rg_ie: (values.ie || values.rgIe)?.trim() || '',
    ie_indicator: values.ieIndicator || '9',
    phone,
    marketing_origin: values.marketingOrigin,
    active: true,
    deleted: false,
    is_draft: false,
    address: {
      ...(values.noAddress ? {} : values.fullAddress),
      noAddress: Boolean(values.noAddress),
      noPhone: Boolean(values.noPhone),
      additionalContacts,
      ...(phoneContactName ? { phoneContactName } : {}),
    },
  };
}

export const saveNewCustomer = (customer: ReturnType<typeof buildCustomerInsert>) =>
  withAbortTimeout(
    supabase.from('people').upsert(customer, { onConflict: 'id', ignoreDuplicates: true }),
    'Gravação do cliente',
    15_000,
  );
