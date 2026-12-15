import type Product from '../../../types/product.type';
import { getSettings } from '../../settingsService';
import { getReadNotificationIds } from './notificationReadState';
import type {
  AppNotification,
  MatchNotificationSummary,
  NotificationSeverity,
} from './notificationTypes';

/** Builds stock-based notifications respecting condition filter and per-product config. */
export const buildProductNotifications = (products: Product[]): AppNotification[] => {
  const readIds = getReadNotificationIds();
  const notifications: AppNotification[] = [];
  const settings = getSettings();
  const allowedConditions = settings.stockNotificationConditions || ['novo'];

  products
    .filter((p) => {
      if (p.deleted || !p.active || p.itemType !== 'product') return false;
      const condition = p.condition || 'novo';
      return allowedConditions.includes(condition as any);
    })
    .forEach((product) => {
      const cfg = product.notificationConfig;
      if (cfg && cfg.enabled === false) return;

      const customNote = cfg?.notifyCustom ? `\nNota: ${cfg.notifyCustom}` : '';
      const addNotif = (
        id: string,
        title: string,
        description: string,
        severity: NotificationSeverity
      ) => {
        notifications.push({
          id,
          title,
          description: description + customNote,
          severity,
          category: 'stock',
          icon:
            severity === 'critical'
              ? 'bi-exclamation-octagon-fill'
              : 'bi-exclamation-triangle-fill',
          link: '/registrations/products',
          createdAt: new Date(),
          read: readIds.has(id),
        });
      };

      if (product.hasVariations && product.variations && product.variations.length > 0) {
        product.variations.forEach((v) => {
          const stock = v.stock ?? 0;
          const minStock = v.minStock ?? 0;

          if ((!cfg || cfg.notifyZeroStock !== false) && stock === 0) {
            addNotif(
              `stock_zero_var_${product.id}_${v.id}`,
              'Variação sem Estoque',
              `"${product.description}" (${v.name}) está sem estoque.`,
              'critical'
            );
          }

          if ((!cfg || cfg.notifyMinStock !== false) && minStock > 0 && stock > 0 && stock <= minStock) {
            addNotif(
              `stock_min_var_${product.id}_${v.id}`,
              'Variação em Estoque Mínimo',
              `"${product.description}" (${v.name}) atingiu o mínimo (${stock}/${minStock}).`,
              'warning'
            );
          }
        });
      } else if (!product.hasVariations) {
        const stock = product.stock ?? 0;
        const minStock = product.minStock ?? 0;

        if ((!cfg || cfg.notifyZeroStock !== false) && stock === 0) {
          addNotif(
            `stock_zero_${product.id}`,
            'Estoque Zerado',
            `"${product.description}" está sem estoque (0 ${product.unit || 'un'}).`,
            'critical'
          );
        }

        if ((!cfg || cfg.notifyMinStock !== false) && minStock > 0 && stock > 0 && stock <= minStock) {
          addNotif(
            `stock_min_${product.id}`,
            'Estoque Mínimo Atingido',
            `"${product.description}" com ${stock} ${product.unit || 'un'} (mínimo: ${minStock}).`,
            'warning'
          );
        }
      }
    });

  return notifications;
};

/** Builds customer desire match notifications for salvado products. */
export const buildMatchNotifications = (
  products: Array<Pick<Product, 'id' | 'description'>>,
  matches: MatchNotificationSummary[]
): AppNotification[] => {
  const readIds = getReadNotificationIds();
  const notifications: AppNotification[] = [];
  const productsById = new Map<string, Pick<Product, 'id' | 'description'>>(
    products.flatMap((product) => (product.id ? ([[product.id, product]] as const) : []))
  );

  matches.forEach((m) => {
    const product = m.productId ? productsById.get(m.productId) : undefined;
    if (m.hasDesire && product) {
      const id = `match_alert_${m.id}`;
      notifications.push({
        id,
        title: 'Oportunidade de Venda!',
        description: `"${product.description}" (Salvado) coincide com o desejo de ${m.customerName || 'um cliente'}.`,
        severity: 'info',
        category: 'match',
        icon: 'bi-stars',
        link: '/customers/desires',
        createdAt: new Date(m.createdAt || new Date()),
        read: readIds.has(id),
      });
    }
  });

  return notifications;
};

/** Builds draft order reminder notifications. */
export const buildOrderNotifications = (draftCount: number): AppNotification[] => {
  const readIds = getReadNotificationIds();
  const notifications: AppNotification[] = [];

  if (draftCount > 0) {
    const id = `draft_orders_alert_${draftCount}`;
    notifications.push({
      id,
      title: 'Pedidos em Rascunho',
      description:
        draftCount === 1
          ? 'Existe 1 pedido em rascunho aguardando finalização.'
          : `Existem ${draftCount} pedidos em rascunho aguardando finalização.`,
      severity: 'info',
      category: 'order',
      icon: 'bi-file-earmark-text-fill',
      link: '/sales-order',
      createdAt: new Date(),
      read: readIds.has(id),
    });
  }

  return notifications;
};
