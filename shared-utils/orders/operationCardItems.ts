import { removeAccents, toTitleCase } from '../productText';
import { resolveOrderItemHandling, type OrderItemPresentationInput } from './orderItemPresentation';

export const OPERATION_ITEM_COLUMN_WIDTH = 240;
export const OPERATION_ITEM_COLUMN_GAP = 12;

export const operationItemAssembly = {
  depot: { label: 'Montagem no depósito', color: '#f59e0b' },
  outside: { label: 'Montagem fora', color: '#dc2626' },
  none: { label: 'Sem montagem', color: '#94a3b8' },
} as const;

type AssemblyKind = keyof typeof operationItemAssembly;

interface HandlingOption {
  label?: string;
  includeInAssemblySchedule?: boolean;
  isAssemblyOutside?: boolean;
}

interface OperationItem extends OrderItemPresentationInput {
  id?: unknown;
  orderItemId?: unknown;
  description?: unknown;
  name?: unknown;
  title?: unknown;
  productName?: unknown;
  product_name?: unknown;
  product?: unknown;
  variationLabel?: unknown;
  variation_label?: unknown;
  material?: unknown;
  color?: unknown;
  observation?: unknown;
  observations?: unknown;
  quantity?: unknown;
  qty?: unknown;
  requiresAssembly?: unknown;
  assemblyOutside?: unknown;
  assembly_outside?: unknown;
  is_assembly_outside?: unknown;
  assemblyDepot?: unknown;
  assembly_depot?: unknown;
  is_assembly_depot?: unknown;
}

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const normalizeHandling = (value: unknown) =>
  removeAccents(text(value).toLowerCase()).replace(/[_-]+/g, ' ');

function assemblyFromLabel(label: string, options: readonly HandlingOption[]): AssemblyKind | undefined {
  if (!label) return undefined;
  const option = options.find((entry) => normalizeHandling(entry?.label) === label);
  if (option) return option.isAssemblyOutside ? 'outside' : option.includeInAssemblySchedule ? 'depot' : 'none';

  if (/sem montagem|nao necessita|apenas entrega|por conta do cliente|cliente montar|entregue desmontado/.test(label)) return 'none';
  if (/montagem (?:fora|externa|no cliente|no endereco|no local|na entrega)|montador|assembly outside/.test(label)) return 'outside';
  if (/montagem (?:interna|no deposito|em deposito|na loja|loja|para retirada)|na caixa com montagem|assembly depot/.test(label)) return 'depot';
  return undefined;
}

export function presentOperationCardItems(
  items: readonly (OperationItem | null | undefined)[],
  {
    handlingOptions = [],
    fallbackHandling = '',
    isReturn = false,
    assemblyKind,
  }: {
    handlingOptions?: readonly HandlingOption[];
    fallbackHandling?: unknown;
    isReturn?: boolean;
    assemblyKind?: AssemblyKind;
  } = {},
) {
  const legacyKind = assemblyFromLabel(normalizeHandling(fallbackHandling), handlingOptions);
  const rows = items.flatMap((item, index) => {
    if (!item) return [];
    const description = text(item.description) || text(item.name) || text(item.title)
      || text(item.productName) || text(item.product_name) || text(item.product) || 'Item';
    const variation = text(item.variationLabel) || text(item.variation_label);
    const details = variation || [text(item.material), text(item.color)].filter(Boolean).join(' · ');
    const detailSuffix = ` ${details.replace(/\s*·\s*/g, ' ')}`;
    const name = details && description.toLowerCase().endsWith(detailSuffix.toLowerCase())
      ? description.slice(0, -detailSuffix.length).trimEnd()
      : description;
    const note = text(item.observation) || text(item.observations);
    const quantity = Number(item.quantity ?? item.qty ?? 1);
    const label = normalizeHandling(resolveOrderItemHandling(item));
    const savedKind = assemblyFromLabel(label, handlingOptions);
    const outside = item.assemblyOutside === true || item.assembly_outside === true || item.is_assembly_outside === true;
    const depot = item.assemblyDepot === true || item.assembly_depot === true || item.is_assembly_depot === true;
    const flagKind = outside ? 'outside' : depot ? 'depot' : item.requiresAssembly === true ? 'outside' : undefined;
    const isService = item.itemType === 'service' || item.item_type === 'service';
    const fallbackKind = label || isService ? undefined : legacyKind;
    const kind = isReturn ? 'none' : assemblyKind ?? savedKind ?? flagKind ?? fallbackKind ?? 'none';

    return [{
      key: `${item.orderItemId ?? item.id ?? 'item'}-${index}`,
      description: name === name.toUpperCase() ? toTitleCase(name) : name,
      details: [details.toLowerCase() === description.toLowerCase() ? '' : details, note].filter(Boolean).join(' · '),
      quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : 1,
      assembly: kind,
    }];
  });
  const kinds = new Set(rows.map((row) => row.assembly));
  return {
    rows,
    units: rows.reduce((total, row) => total + row.quantity, 0),
    legend: (['depot', 'outside', 'none'] as const).filter((kind) => kinds.has(kind)),
  };
}

export type OperationCardItems = ReturnType<typeof presentOperationCardItems>;
