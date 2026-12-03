import { withTimeout } from '../../core/withTimeout';

export const PRODUCT_CODE_RESERVATION_ERROR =
  'Não foi possível reservar um código para o produto. Verifique a conexão e tente novamente.';

type ReservationResponse = { data: unknown; error: unknown };

/** A timeout may consume a number, but must never invent or reuse one. */
export async function readReservedProductCode(
  request: PromiseLike<ReservationResponse>,
  label: string,
): Promise<string> {
  let result: ReservationResponse | null;
  try {
    result = await withTimeout<ReservationResponse | null>(request, 10_000, null, label);
  } catch {
    throw new Error(PRODUCT_CODE_RESERVATION_ERROR);
  }
  if (result?.error || typeof result?.data !== 'string' || !/^\d{6,}$/.test(result.data)) {
    throw new Error(PRODUCT_CODE_RESERVATION_ERROR);
  }
  return result.data;
}
