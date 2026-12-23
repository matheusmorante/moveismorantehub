import FullAddress from './fullAddress.type';
import type { SavedAdditionalContact } from '../../../../shared-utils/people/customerContacts';

type CustomerData = {
  id?: string;
  personType?: 'PF' | 'PJ';
  fullName: string;
  phone: string;
  phoneContactName?: string;
  email?: string;
  cpfCnpj?: string;
  document?: string; // Campo legado ainda presente em pedidos antigos.
  ie?: string;
  rgIe?: string;
  ieIndicator?: '1' | '2' | '9';
  noPhone?: boolean;
  noAddress?: boolean;
  fullAddress: FullAddress;
  additionalContacts?: SavedAdditionalContact[];
  observations?: string;
};

export default CustomerData;
