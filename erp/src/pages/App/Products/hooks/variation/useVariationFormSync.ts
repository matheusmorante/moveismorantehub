import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { Product, Variation } from '@/pages/types/product.type';
import { areSyncValuesEqual } from '../form/fields/productFormSyncRules';
import { buildInitialVariationFormData } from './variationFormDefaults';
import type { VariationTabId } from './variationForm.types';

interface UseVariationFormSyncParams {
  isOpen: boolean;
  isStockistOnly: boolean;
  isDraft: boolean;
  isSingleVariation: boolean;
  identity: string;
  parentProduct: Product;
  variation: Variation | null;
  allParentImages: string[];
  formData: Variation | null;
  activeTab: VariationTabId;
  setFormData: Dispatch<SetStateAction<Variation | null>>;
  setActiveTab: Dispatch<SetStateAction<VariationTabId>>;
  setVarDiscountFixed: (value: number | null) => void;
  setVarDiscountPercent: (value: number | null) => void;
}

const syncParentFieldsIntoVariation = (
  previous: Variation | null,
  parentProduct: Product,
  isDraft: boolean
): Variation | null => {
  if (!previous) return previous;
  const next = { ...previous };
  let changed = false;

  const inherit = <K extends keyof Variation>(
    field: K,
    enabled: boolean,
    value: Variation[K]
  ) => {
    if (enabled && next[field] !== value) {
      next[field] = value;
      changed = true;
    }
  };

  inherit('unitPrice', Boolean(previous.syncUnitPrice), parentProduct.unitPrice || 0);
  inherit(
    'promoPrice',
    previous.syncPromoPrice !== false && Boolean(previous.syncUnitPrice),
    parentProduct.promoPrice
  );
  inherit('costPrice', Boolean(previous.syncCostPrice), parentProduct.costPrice || 0);
  inherit('description', Boolean(previous.syncDescription), parentProduct.description);
  inherit('width', Boolean(previous.syncWidth), parentProduct.width);
  inherit('height', Boolean(previous.syncHeight), parentProduct.height);
  inherit('depth', Boolean(previous.syncDepth), parentProduct.depth);
  inherit('weight', Boolean(previous.syncWeight), parentProduct.weight);

  const syncedFiscalSnapshot = {
    ...(parentProduct.fiscal || {}),
    ...(previous.syncNcm === false ? { ncm: previous.fiscal?.ncm } : {}),
  };
  if (previous.syncFiscal && !areSyncValuesEqual(previous.fiscal || {}, syncedFiscalSnapshot)) {
    next.fiscal = parentProduct.fiscal
      ? {
          ...parentProduct.fiscal,
          ...(previous.syncNcm === false ? { ncm: previous.fiscal?.ncm } : {}),
        }
      : previous.syncNcm === false && previous.fiscal?.ncm
        ? { ncm: previous.fiscal.ncm }
        : undefined;
    changed = true;
  }

  return changed ? { ...next, ...(isDraft ? { active: false } : {}) } : previous;
};

/**
 * Gerencia efeitos de sincronização e inicialização do formulário de variação
 * quando aberto ou quando o produto pai sofre alterações herdáveis.
 */
export function useVariationFormSync({
  isOpen,
  isStockistOnly,
  isDraft,
  isSingleVariation,
  identity,
  parentProduct,
  variation,
  allParentImages,
  formData,
  activeTab,
  setFormData,
  setActiveTab,
  setVarDiscountFixed,
  setVarDiscountPercent,
}: UseVariationFormSyncParams): void {
  // 1. Sincroniza título quando o nome da variação é modificado
  useEffect(() => {
    if (!formData) return;
    if (formData.title !== formData.name || formData.marketplaceTitle !== formData.name) {
      setFormData((prev) =>
        prev ? { ...prev, title: prev.name, marketplaceTitle: prev.name } : null
      );
    }
  }, [formData?.name, formData?.title, formData?.marketplaceTitle, setFormData]);

  // 2. Sincroniza prefixo do pai caso o produto pai mude de nome
  useEffect(() => {
    setFormData((previous) => {
      if (!previous) return previous;
      const parentPrefix = (parentProduct.name || parentProduct.description || '').trim();
      if (!parentPrefix) return previous;

      const currentName = (previous.name || '').trim();
      return !currentName ? { ...previous, name: parentPrefix } : previous;
    });
  }, [parentProduct.name, parentProduct.description, setFormData]);

  // 3. Atualiza a cópia de trabalho da variação enquanto o pai é editado
  useEffect(() => {
    setFormData((previous) => syncParentFieldsIntoVariation(previous, parentProduct, isDraft));
  }, [
    parentProduct.unitPrice,
    parentProduct.promoPrice,
    parentProduct.costPrice,
    parentProduct.description,
    parentProduct.width,
    parentProduct.height,
    parentProduct.depth,
    parentProduct.weight,
    parentProduct.fiscal,
    isDraft,
    setFormData,
  ]);

  // 4. Inicializa o formulário ao abrir ou trocar de variação
  useEffect(() => {
    if (!isOpen) return;
    const varImgs = Array.isArray(variation?.images)
      ? variation.images.filter(Boolean)
      : typeof (variation as any)?.image_url === 'string' && (variation as any).image_url.trim()
        ? (variation as any).image_url.split(',').filter(Boolean)
        : [];
    const hasNoImages = varImgs.length === 0;

    setActiveTab(
      (isSingleVariation || hasNoImages) && Boolean(variation) && !isStockistOnly
        ? 'fotos'
        : 'identificacao'
    );
    const initial = buildInitialVariationFormData(
      parentProduct,
      variation,
      isDraft,
      isSingleVariation,
      allParentImages
    );
    setFormData(initial.formData);
    setVarDiscountFixed(initial.discountFixed);
    setVarDiscountPercent(initial.discountPercent);
  }, [identity, isOpen, isStockistOnly, isDraft]);

  useEffect(() => {
    if (
      isStockistOnly &&
      (activeTab === 'fotos' || activeTab === 'tecnico' || activeTab === 'descricao')
    ) {
      setActiveTab('identificacao');
    }
  }, [isStockistOnly, activeTab, setActiveTab]);
}
