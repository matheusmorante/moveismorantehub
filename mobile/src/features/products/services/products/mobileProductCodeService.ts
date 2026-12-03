import { supabase } from '../../../../services/supabaseClient';
import { readReservedProductCode } from '../../../../../../shared-utils/products/core/productCodeReservation';

/** Fetches the next six-digit product code used by the ERP registration flow. */
export const getNextSequentialProductCode = (): Promise<string> =>
  readReservedProductCode(supabase.rpc('reserve_next_product_code'), 'mobile:reservar-codigo-produto');
