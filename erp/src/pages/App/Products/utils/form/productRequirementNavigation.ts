export type ProductFormTabKey =
  | 'geral'
  | 'ambientes'
  | 'estoque'
  | 'variacoes'
  | 'composicao'
  | 'ecommerce'
  | 'description'
  | 'technical'
  | 'fiscal';

export const PRODUCT_REQUIREMENT_FIELD_MAP: Record<
  string,
  { tab: ProductFormTabKey; fieldId: string }
> = {
  description: { tab: 'geral', fieldId: 'field-product-name' },
  name: { tab: 'geral', fieldId: 'field-product-name' },
  code: { tab: 'geral', fieldId: 'field-product-code' },
  sku: { tab: 'geral', fieldId: 'field-product-code' },
  marketplaceTitle: { tab: 'geral', fieldId: 'field-product-name' },
  title: { tab: 'geral', fieldId: 'field-product-name' },
  categories: { tab: 'geral', fieldId: 'field-product-categories' },
  productKind: { tab: 'geral', fieldId: 'field-product-kind' },
  origin: { tab: 'geral', fieldId: 'field-product-kind' },
  opportunityId: { tab: 'geral', fieldId: 'field-product-opportunity' },
  unitPrice: { tab: 'estoque', fieldId: 'field-unit-price' },
  supplier: { tab: 'estoque', fieldId: 'field-main-supplier' },
  mainSupplierId: { tab: 'estoque', fieldId: 'field-main-supplier' },
  stock: { tab: 'estoque', fieldId: 'field-stock' },
  costPrice: { tab: 'estoque', fieldId: 'field-cost-price' },
  images: { tab: 'ecommerce', fieldId: 'field-product-images' },
  dimensions: { tab: 'technical', fieldId: 'field-product-dimensions' },
  technical: { tab: 'technical', fieldId: 'field-product-dimensions' },
  descriptionText: { tab: 'description', fieldId: 'field-product-description' },
  variations: { tab: 'variacoes', fieldId: 'variations-tab-section' },
  width: { tab: 'technical', fieldId: 'field-product-dimensions' },
  height: { tab: 'technical', fieldId: 'field-product-dimensions' },
  depth: { tab: 'technical', fieldId: 'field-product-dimensions' },
  ncm: { tab: 'fiscal', fieldId: 'field-product-ncm' },
};

/**
 * Rola suavemente até o campo com pendência, foca no input e ativa animação temporária de destaque.
 */
export function scrollToRequirementField(
  fieldKey: string,
  setActiveTab: (tab: ProductFormTabKey) => void,
  onBeforeNavigate?: () => void
): void {
  const target = PRODUCT_REQUIREMENT_FIELD_MAP[fieldKey];
  if (!target) return;

  if (onBeforeNavigate) {
    onBeforeNavigate();
  }
  setActiveTab(target.tab);

  setTimeout(() => {
    const el = document.getElementById(target.fieldId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = el.querySelector('input, select, textarea') as HTMLElement;
      if (input && typeof input.focus === 'function') {
        input.focus();
      }
      el.classList.add(
        'ring-4',
        'ring-amber-400',
        'ring-offset-2',
        'border-amber-500',
        'animate-pulse',
        'bg-amber-50/50',
        'dark:bg-amber-950/20'
      );
      setTimeout(() => {
        el.classList.remove(
          'ring-4',
          'ring-amber-400',
          'ring-offset-2',
          'border-amber-500',
          'animate-pulse',
          'bg-amber-50/50',
          'dark:bg-amber-950/20'
        );
      }, 3000);
    }
  }, 150);
}
