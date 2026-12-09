import type Purchase from '../../types/purchase.type';
import type { PurchaseItem } from '../../types/purchase.type';

export interface RawPurchaseItemSnapshot {
  productId?: unknown;
  variationId?: unknown;
  description?: unknown;
  quantity?: unknown;
  receivedQuantity?: unknown;
  baseCost?: unknown;
  discountUnit?: unknown;
  unitCost?: unknown;
  totalCost?: unknown;
}

export interface RawPurchaseItemRow {
  item_index?: unknown;
  product_id?: unknown;
  variation_id?: unknown;
  description?: unknown;
  quantity?: unknown;
  base_cost?: unknown;
  discountUnit?: unknown;
  unit_cost?: unknown;
  total_cost?: unknown;
  item_snapshot?: RawPurchaseItemSnapshot | null;
}

export interface RawPurchaseRow extends Record<string, unknown> {
  id: unknown;
  purchase_number?: unknown;
  supplier_id?: unknown;
  supplier_name?: unknown;
  date?: unknown;
  total_value?: unknown;
  observation?: unknown;
  status?: unknown;
  invoice_number?: unknown;
  invoice_date?: unknown;
  invoice_status?: unknown;
  fiscal_key?: unknown;
  attachments?: unknown;
  discount_percent?: unknown;
  ipi_value?: unknown;
  freight_percent?: unknown;
  created_at?: unknown;
  stockProcessed?: unknown;
  purchase_items?: RawPurchaseItemRow[] | null;
  items?: PurchaseItem[] | null;
}

export const buildPurchaseDbUpdates = (updates: Partial<Purchase>): Record<string, unknown> => {
  const dbUpdates: Record<string, unknown> = {};
  if (updates.supplierId !== undefined) dbUpdates.supplier_id = updates.supplierId || null;
  if (updates.supplierName !== undefined) dbUpdates.supplier_name = updates.supplierName || null;
  if (updates.date !== undefined) {
    dbUpdates.date = updates.date ? new Date(updates.date).toISOString() : new Date().toISOString();
  }
  if (updates.totalValue !== undefined) dbUpdates.total_value = updates.totalValue;
  if (updates.observation !== undefined) dbUpdates.observation = updates.observation || '';
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.stockProcessed !== undefined) dbUpdates.stockProcessed = updates.stockProcessed;
  if (updates.invoiceNumber !== undefined) dbUpdates.invoice_number = updates.invoiceNumber || null;
  if (updates.invoiceDate !== undefined) {
    dbUpdates.invoice_date =
      updates.invoiceDate && updates.invoiceDate.trim() !== ''
        ? new Date(updates.invoiceDate).toISOString()
        : null;
  }
  if (updates.invoiceStatus !== undefined) dbUpdates.invoice_status = updates.invoiceStatus;
  if (updates.fiscalKey !== undefined) dbUpdates.fiscal_key = updates.fiscalKey || null;
  if (updates.attachments !== undefined) dbUpdates.attachments = updates.attachments || [];
  if (updates.discountPercent !== undefined) {
    dbUpdates.discount_percent = updates.discountPercent || 0;
  }
  if (updates.ipiPercent !== undefined) dbUpdates.ipi_value = updates.ipiPercent || 0;
  if (updates.freightPercent !== undefined) dbUpdates.freight_percent = updates.freightPercent || 0;
  return dbUpdates;
};

export const mapPurchaseToDB = (p: Purchase): Record<string, unknown> => ({
  supplier_id: p.supplierId || null,
  supplier_name: p.supplierName || null,
  date: p.date ? new Date(p.date).toISOString() : new Date().toISOString(),
  total_value: p.totalValue || 0,
  observation: p.observation || '',
  status: p.status || 'ordered',
  invoice_number: p.invoiceNumber || null,
  invoice_date:
    p.invoiceDate && p.invoiceDate.trim() !== '' ? new Date(p.invoiceDate).toISOString() : null,
  invoice_status: p.invoiceStatus || 'pending',
  fiscal_key: p.fiscalKey || null,
  attachments: p.attachments || [],
  discount_percent: Number(p.discountPercent || 0),
  ipi_value: p.ipiPercent || 0,
  freight_percent: p.freightPercent || 0,
  created_at: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
});

export const mapPurchaseFromDB = (
  rawData: RawPurchaseRow | object,
  sequentialIndex?: number,
): Purchase => {
  const data = rawData as RawPurchaseRow;
  const items: PurchaseItem[] =
    Array.isArray(data.purchase_items) && data.purchase_items.length > 0
      ? [...data.purchase_items]
          .sort((a, b) => Number(a.item_index || 0) - Number(b.item_index || 0))
          .map((pi) => ({
            productId: String(pi.product_id || pi.item_snapshot?.productId || ''),
            variationId:
              pi.variation_id || pi.item_snapshot?.variationId
                ? String(pi.variation_id || pi.item_snapshot?.variationId)
                : undefined,
            description: String(pi.description || pi.item_snapshot?.description || ''),
            quantity: Number(pi.quantity || 1),
            receivedQuantity:
              pi.item_snapshot?.receivedQuantity !== undefined
                ? Number(pi.item_snapshot.receivedQuantity)
                : undefined,
            baseCost: Number(pi.base_cost ?? pi.item_snapshot?.baseCost ?? 0),
            discountUnit: Number(pi.item_snapshot?.discountUnit ?? pi.discountUnit ?? 0),
            unitCost: Number(pi.unit_cost ?? pi.item_snapshot?.unitCost ?? 0),
            totalCost: Number(pi.total_cost ?? pi.item_snapshot?.totalCost ?? 0),
          }))
      : Array.isArray(data.items)
        ? data.items
        : [];

  return {
    id: data.id !== undefined && data.id !== null ? String(data.id) : '',
    purchaseNumber: data.purchase_number
      ? Number(data.purchase_number)
      : sequentialIndex !== undefined
        ? sequentialIndex
        : undefined,
    supplierId: typeof data.supplier_id === 'string' ? data.supplier_id : '',
    supplierName: typeof data.supplier_name === 'string' ? data.supplier_name : '',
    date: String(data.date || ''),
    items,
    totalValue: Number(data.total_value),
    observation: typeof data.observation === 'string' ? data.observation : undefined,
    status:
      data.status === 'opened' || !data.status
        ? 'ordered'
        : (data.status as Purchase['status']),
    invoiceNumber: typeof data.invoice_number === 'string' ? data.invoice_number : undefined,
    invoiceDate: typeof data.invoice_date === 'string' ? data.invoice_date : undefined,
    invoiceStatus:
      typeof data.invoice_status === 'string'
        ? (data.invoice_status as Purchase['invoiceStatus'])
        : undefined,
    fiscalKey: typeof data.fiscal_key === 'string' ? data.fiscal_key : undefined,
    attachments: Array.isArray(data.attachments)
      ? (data.attachments as Purchase['attachments'])
      : [],
    discountPercent: Number(data.discount_percent || 0),
    ipiPercent: data.ipi_value ? Number(data.ipi_value) : 0,
    freightPercent: data.freight_percent ? Number(data.freight_percent) : 0,
    createdAt: typeof data.created_at === 'string' ? data.created_at : undefined,
    stockProcessed: Boolean(data.stockProcessed),
  };
};

export const assignPurchaseNumbers = (rawPurchases: RawPurchaseRow[]): Purchase[] => {
  // Ordena do mais antigo para o mais novo para atribuir números sequenciais 1, 2, 3...
  const sortedAsc = [...rawPurchases].sort((a, b) => {
    const timeA = new Date(String(a.created_at || a.date || 0)).getTime();
    const timeB = new Date(String(b.created_at || b.date || 0)).getTime();
    return timeA - timeB;
  });

  const mapped = sortedAsc.map((p, index) => mapPurchaseFromDB(p, index + 1));

  // Retorna ordenado decrescente por data para a interface
  return mapped.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
};
