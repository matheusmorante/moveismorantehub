import { supabase } from '@/pages/utils/supabaseConfig';
import type Product from '../../../types/product.type';
import { getSettings } from '../../settingsService';
import { isIdentifiedTestArtifact } from '../../../../../../shared-utils/testing/testArtifactPolicy';
import { withAbortTimeout } from '../../../../../../shared-utils/core/withAbortTimeout';
import {
  buildOrderNotifications,
  buildProductNotifications,
} from './notificationBuilders';
import type { AppNotification, MatchNotificationSummary } from './notificationTypes';

/** Fetches product stock summaries and builds stock notifications. */
export const fetchNotificationProductSource = async (
  signal: AbortSignal
): Promise<{
  products: Array<Pick<Product, 'id' | 'description'>>;
  productNotifications: AppNotification[];
} | null> => {
  const { data: pData, error: pError } = await withAbortTimeout(
    supabase.rpc('notification_product_summaries', {
      p_conditions: getSettings().stockNotificationConditions || ['novo'],
    }),
    'alertas:produtos',
    15_000,
    signal
  );
  if (pError || !Array.isArray(pData)) return null;

  const fullProducts: Product[] = pData
    .filter((d: any) => !isIdentifiedTestArtifact(d))
    .map((d: any) => ({
      id: String(d.id),
      description: d.description,
      stock: Number(d.stock ?? 0),
      minStock: Number(d.min_stock ?? 0),
      unit: d.unit || 'un',
      active: d.active,
      deleted: d.deleted,
      hasVariations: d.has_variations,
      variations: d.variations,
      itemType: d.item_type || 'product',
      unitPrice: Number(d.unit_price ?? 0),
      condition: d.condition || '',
      notificationConfig: d.notification_config,
    }));

  return {
    products: fullProducts.map(({ id, description }) => ({ id, description })),
    productNotifications: buildProductNotifications(fullProducts),
  };
};

/** Fetches draft order count and builds order notifications. */
export const fetchNotificationOrderSource = async (
  signal: AbortSignal
): Promise<{ draftCount: number; orderNotifications: AppNotification[] } | null> => {
  const { data, error } = await withAbortTimeout(
    supabase.rpc('notification_draft_order_count'),
    'alertas:rascunhos',
    25_000,
    signal
  );
  if (error || !Number.isSafeInteger(data) || data < 0) return null;
  return { draftCount: data, orderNotifications: buildOrderNotifications(data) };
};

/** Fetches unnotified desire matches mapped to MatchNotificationSummary. */
export const fetchNotificationMatchRows = async (
  signal: AbortSignal
): Promise<MatchNotificationSummary[] | null> => {
  const { data, error } = await withAbortTimeout(
    supabase
      .from('desire_matches')
      .select('id,product_id,created_at,customer_desires(customer_name)')
      .eq('notified', false),
    'alertas:interesses',
    15_000,
    signal
  );
  if (error || !Array.isArray(data)) return null;

  return data.map((match: any) => {
    const desire = Array.isArray(match.customer_desires)
      ? match.customer_desires[0]
      : match.customer_desires;
    return {
      id: String(match.id),
      productId: match.product_id == null ? null : String(match.product_id),
      createdAt: match.created_at || null,
      hasDesire: Boolean(desire),
      customerName: desire?.customer_name || null,
    };
  });
};
