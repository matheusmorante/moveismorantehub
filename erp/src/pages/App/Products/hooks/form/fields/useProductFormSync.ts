import { useEffect, useRef } from 'react';
import type Product from '@/pages/types/product.type';
import { calculateProductFinalPurchasePrice } from '../../../../../../../../shared-utils/productPurchasePricing';
import {
  areSyncValuesEqual,
  buildSimpleVariationInheritedPatch,
  computeSynchronizedParentVariations,
} from './productFormSyncRules';

interface UseProductFormSyncParams {
  readonly formData: Partial<Product>;
  readonly setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  readonly isExistingProduct?: boolean;
}

/**
 * Sincroniza continuamente campos computados e herdados no formulário de produtos:
 * 1. Custo final de compra (custo + IPI + frete).
 * 2. Propagação Pai -> Variações.
 * 3. Agregação de estoque Variações -> Pai.
 * 4. Herança para variação única de produto simples (criação e ficha técnica existente).
 */
export function useProductFormSync({
  formData,
  setFormData,
  isExistingProduct = false,
}: UseProductFormSyncParams): void {
  const previousParentNameRef = useRef<{ productId: string; name: string } | null>(null);

  useEffect(() => {
    const final = calculateProductFinalPurchasePrice(
      formData.costPrice || 0,
      formData.ipiPercent || 0,
      formData.freightCost || 0,
      formData.freightType || 'fixed',
      formData.ipiType || 'percentage'
    );
    if (Math.abs(final - (formData.finalPurchasePrice || 0)) > 0.01) {
      setFormData((prev) => ({ ...prev, finalPurchasePrice: final }));
    }
  }, [
    formData.costPrice,
    formData.ipiPercent,
    formData.ipiType,
    formData.freightCost,
    formData.freightType,
    formData.finalPurchasePrice,
    setFormData,
  ]);

  useEffect(() => {
    if (!formData.variations?.length) return;
    const productId = String(formData.id || formData.code || '');
    const parentName = String(formData.name || formData.description || '').trim();
    const previousParent = previousParentNameRef.current;
    const previousParentName = previousParent?.productId === productId ? previousParent.name : '';
    const parentNameChanged = Boolean(previousParentName && previousParentName !== parentName);
    previousParentNameRef.current = { productId, name: parentName };

    const nextVariations = computeSynchronizedParentVariations({
      formData,
      parentName,
      previousParentName,
      parentNameChanged,
    });
    if (nextVariations) {
      setFormData((prev) => ({ ...prev, variations: nextVariations }));
    }
  }, [
    formData.id,
    formData.code,
    formData.name,
    formData.description,
    formData.unitPrice,
    formData.costPrice,
    formData.promoPrice,
    formData.width,
    formData.height,
    formData.depth,
    formData.weight,
    formData.condition,
    formData.fiscal,
    formData.variations,
    setFormData,
  ]);

  useEffect(() => {
    if (!formData.hasVariations || !formData.variations?.length) return;
    const totalStock = formData.variations.reduce((acc, v) => acc + (v.stock || 0), 0);
    if (formData.stock !== totalStock) {
      setFormData((prev) => ({ ...prev, stock: totalStock }));
    }
  }, [formData.variations, formData.hasVariations, formData.stock, setFormData]);

  useEffect(() => {
    const variation = formData.variations?.[0];
    if (isExistingProduct || formData.hasVariations || formData.variations?.length !== 1 || !variation) {
      return;
    }
    const patch = buildSimpleVariationInheritedPatch(formData, variation);
    if (!patch) return;

    setFormData((prev) => ({
      ...prev,
      variations: prev.variations?.map((item) =>
        item.id === variation.id ? { ...item, ...patch } : item
      ),
    }));
  }, [
    formData.hasVariations,
    formData.name,
    formData.title,
    formData.marketplaceTitle,
    formData.barcode,
    formData.stock,
    formData.unitPrice,
    formData.promoPrice,
    formData.costPrice,
    formData.condition,
    formData.description,
    formData.fiscal,
    formData.width,
    formData.height,
    formData.depth,
    formData.weight,
    formData.ipiPercent,
    formData.ipiType,
    formData.freightCost,
    formData.freightType,
    formData.finalPurchasePrice,
    formData.minStock,
    formData.leadTime,
    formData.avgMonthlySales,
    formData.classification,
    formData.technicalValues,
    formData.images,
    formData.variations,
    isExistingProduct,
    setFormData,
  ]);

  useEffect(() => {
    const variation = formData.variations?.[0];
    if (!isExistingProduct || formData.hasVariations || formData.variations?.length !== 1 || !variation) {
      return;
    }

    const technicalValues =
      formData.technicalValues == null ? variation.technicalValues : { ...formData.technicalValues };
    if (areSyncValuesEqual(variation.technicalValues, technicalValues)) return;

    setFormData((previous) => ({
      ...previous,
      variations: previous.variations?.map((item) =>
        item.id === variation.id ? { ...item, technicalValues } : item
      ),
    }));
  }, [formData.hasVariations, formData.technicalValues, formData.variations, isExistingProduct, setFormData]);
}
