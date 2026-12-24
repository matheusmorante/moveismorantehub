import { z } from 'zod';

const customerContactSchema = z.object({
  type: z.enum(['own', 'third_party']),
  phone: z.string().trim(),
  name: z.string().trim(),
});

export const customerContactListSchema = z.array(customerContactSchema);
export type CustomerContact = z.infer<typeof customerContactSchema>;
export type SavedAdditionalContact = Omit<CustomerContact, 'type'> & { type?: CustomerContact['type'] };

export const CUSTOMER_CONTACT_TYPES = [
  { value: 'own', label: 'Próprio' },
  { value: 'third_party', label: 'De terceiro' },
] as const;

type CustomerContactSource = {
  phone?: unknown;
  phoneContactName?: unknown;
  additionalContacts?: unknown;
  noPhone?: boolean;
  fullAddress?: unknown;
  address?: unknown;
};

const contactName = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const contactPhone = (value: unknown) => typeof value === 'number' ? String(value) : contactName(value);

function readAddressContactField(
  customer: CustomerContactSource,
  field: 'phoneContactName' | 'additionalContacts',
): unknown {
  const fullAddress = customer.fullAddress;
  const address = customer.address;
  if (fullAddress && typeof fullAddress === 'object' && field in fullAddress) {
    return (fullAddress as Record<typeof field, unknown>)[field];
  }
  if (address && typeof address === 'object' && field in address) {
    return (address as Record<typeof field, unknown>)[field];
  }
  return undefined;
}

export function getCustomerPhoneContactName(customer: CustomerContactSource = {}): string {
  return contactName(customer.phoneContactName ?? readAddressContactField(customer, 'phoneContactName'));
}

export function createCustomerContact(type: CustomerContact['type']): CustomerContact {
  return { type, phone: '', name: '' };
}

export function getCustomerContacts(person: CustomerContactSource = {}): CustomerContact[] {
  const primaryName = getCustomerPhoneContactName(person);
  const primary: CustomerContact = {
    type: primaryName ? 'third_party' : 'own',
    phone: contactPhone(person.phone),
    name: primaryName,
  };

  const saved = person.additionalContacts ?? readAddressContactField(person, 'additionalContacts');
  const additional = Array.isArray(saved)
    ? saved.flatMap((contact): CustomerContact[] => {
        const name = contactName(contact?.name);
        const phone = contactPhone(contact?.phone);
        if (!name && !phone) return [];
        const type = contact.type === 'own' || contact.type === 'third_party'
          ? contact.type
          : name ? 'third_party' : 'own';
        return [{ type, phone, name }];
      })
    : [];

  return [primary, ...additional];
}

export function formatCustomerContact(
  contact: Pick<CustomerContact, 'type' | 'phone' | 'name'>,
): string {
  const phone = contactPhone(contact.phone);
  const name = contactName(contact.name);
  if (!phone) return '';
  return contact.type === 'third_party' && name ? `${phone} (${name})` : phone;
}

export function getFormattedCustomerContacts(customer: CustomerContactSource = {}): string[] {
  const contacts = getCustomerContacts(customer);
  const visibleContacts = customer.noPhone ? contacts.slice(1) : contacts;
  const formatted: string[] = [];
  const seen = new Set<string>();

  for (const contact of visibleContacts) {
    const label = formatCustomerContact(contact);
    if (!label) continue;
    const dedupeKey = label.toLocaleLowerCase('pt-BR');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    formatted.push(label);
  }

  return formatted;
}

export function groupCustomerContacts(customer: CustomerContactSource = {}) {
  const contacts = getCustomerContacts(customer);
  const visibleContacts = customer.noPhone ? contacts.slice(1) : contacts;

  return {
    ownPhones: visibleContacts.filter((contact) => contact.type === 'own' && contact.phone)
      .map((contact) => contact.phone),
    thirdPartyContacts: visibleContacts.filter((contact) => contact.type === 'third_party'),
  };
}

export function splitCustomerContacts([primary, ...additional]: CustomerContact[], noPhone?: boolean) {
  if (!primary) throw new Error('Informe o contato principal.');
  return {
    phone: noPhone ? '' : primary.phone,
    phoneContactName: !noPhone && primary.type === 'third_party' ? primary.name : '',
    additionalContacts: additional.map(({ type, phone, name }) => ({
      type,
      phone,
      name: type === 'third_party' ? name : '',
    })),
  };
}

export function formatPersonPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  const area = digits.slice(0, 2);
  const number = digits.slice(2);
  const prefixLength = digits.length > 10 ? 5 : 4;
  return `(${area}) ${number.slice(0, prefixLength)}${
    number.length > prefixLength ? `-${number.slice(prefixLength)}` : ''
  }`;
}
