import { supabase } from '@/pages/utils/supabaseConfig';
import type Order from '@/pages/types/order.type';
import type { FiscalAcquisitionPurpose } from '@/pages/types/order.type';
import type { NfeItemWithFiscal } from '../NfeItemsSection';

export type NfeSaleDraft = NonNullable<NonNullable<Order['nfeDraft']>['1']>;

export type NfeSaleDraftRow = {
  environment: 1 | 2;
  draft: NfeSaleDraft | null;
  revision: number;
};

const TABLE = 'nfe_sale_drafts';

export function buildNfeSaleDraft(
  recipientTaxId: string,
  nfeItems: NfeItemWithFiscal[],
  acquisitionPurpose?: FiscalAcquisitionPurpose | null
): NfeSaleDraft {
  const taxId = recipientTaxId.trim();
  return {
    ...(taxId ? { recipientTaxId: taxId } : {}),
    ...(acquisitionPurpose ? { acquisitionPurpose } : {}),
    items: nfeItems.map((item) => {
      const productId = item.fiscalSnapshotProductId || item.productId;
      const variationId = item.fiscalSnapshotVariationId || item.variationId;
      return {
        ...(item.orderItemId ? { orderItemId: item.orderItemId } : {}),
        ...(productId ? { productId } : {}),
        ...(variationId ? { variationId } : {}),
        fiscal: { ...item.fiscal },
      };
    }),
  };
}

export async function loadNfeSaleDrafts(orderId: string): Promise<NfeSaleDraftRow[]> {
  const { data, error } = await supabase.from(TABLE)
    .select('environment,draft,revision')
    .eq('order_id', orderId)
    .returns<NfeSaleDraftRow[]>();
  if (error) throw new Error('Não foi possível carregar o rascunho fiscal.', { cause: error });
  return data ?? [];
}

/** One optimistic write scoped to the fiscal table and a single environment. */
export async function saveNfeSaleDraft({
  orderId, orderUpdatedAt, environment, draft, expectedRevision,
}: {
  orderId: string;
  orderUpdatedAt: string;
  environment: 1 | 2;
  draft: NfeSaleDraft | null;
  expectedRevision: number | null;
}): Promise<number | null> {
  const changes = { draft, order_updated_at: orderUpdatedAt, revision: (expectedRevision ?? 0) + 1 };
  const mutation = expectedRevision === null
    ? supabase.from(TABLE).insert({ order_id: orderId, environment, ...changes })
    : supabase.from(TABLE).update(changes).eq('order_id', orderId)
        .eq('environment', environment).eq('revision', expectedRevision);
  const { data, error } = await mutation.select('revision').maybeSingle();
  if (error?.code === '23505' && expectedRevision === null) return null;
  if (error?.code === '42501') {
    throw new Error('O pedido ou a permissão fiscal mudou. Reabra a emissão para conferir os dados atuais.', { cause: error });
  }
  if (error) throw new Error('Não foi possível salvar o rascunho fiscal.', { cause: error });
  return data?.revision === changes.revision ? changes.revision : null;
}
