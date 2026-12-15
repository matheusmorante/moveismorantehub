// @vitest-environment happy-dom
import { renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { vi, describe, expect, it } from 'vitest';
import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';
import { serializeProductFormForDirtyCheck } from '../../../utils/form/productFormDirtyCheck';
import {
  areSyncValuesEqual,
  buildSimpleVariationInheritedPatch,
  computeSynchronizedParentVariations,
} from '../fields/productFormSyncRules';
import { useProductFormSync } from '../fields/useProductFormSync';
import {
  LOCAL_STORAGE_KEY,
  notifySubscribers,
  subscribeToProducts,
} from '@/pages/utils/productService/drafts/productLocalCache';

const makeVariation = (): Variation => ({
  id: 'variation-1',
  name: 'Nome antigo',
  sku: 'SKU-1',
  stock: 1,
  unitPrice: 10,
  costPrice: 5,
  active: false,
  attributes: [{ name: 'Cor', value: 'Azul' }],
  images: ['https://img.test/old.jpg'],
  syncUnitPrice: true,
  syncCostPrice: true,
});

describe('useProductFormSync simple creation inheritance', () => {
  it('inherits the parent fields and photos in the sole variation', async () => {
    const { result } = renderHook(() => {
      const [formData, setFormData] = useState<Partial<Product>>({
        name: 'Mesa',
        title: 'Mesa principal',
        marketplaceTitle: 'Mesa catálogo',
        barcode: '123456',
        stock: 8,
        unitPrice: 120,
        promoPrice: 100,
        costPrice: 55,
        condition: 'novo',
        description: 'Mesa de madeira',
        fiscal: { ncm: '94032000' },
        width: 90,
        height: 75,
        depth: 60,
        weight: 25,
        ipiPercent: 4,
        ipiType: 'percentage',
        freightCost: 12,
        freightType: 'fixed',
        minStock: 2,
        technicalValues: { Material: 'MDF', Acabamento: 'Fosco' },
        images: ['https://img.test/mesa.jpg'],
        hasVariations: false,
        variations: [makeVariation()],
      });

      useProductFormSync({ formData, setFormData });
      return formData;
    });

    await waitFor(() => {
      expect(result.current.variations?.[0]).toMatchObject({
        name: 'Mesa',
        title: 'Mesa principal',
        marketplaceTitle: 'Mesa catálogo',
        barcode: '123456',
        stock: 8,
        unitPrice: 120,
        promoPrice: 100,
        costPrice: 55,
        condition: 'novo',
        description: 'Mesa de madeira',
        fiscal: { ncm: '94032000' },
        width: 90,
        height: 75,
        depth: 60,
        weight: 25,
        ipiPercent: 4,
        freightCost: 12,
        minStock: 2,
        attributes: [],
        technicalValues: { Material: 'MDF', Acabamento: 'Fosco' },
        images: ['https://img.test/mesa.jpg'],
      });
    });
  });

  it('does not overwrite variation fields for an existing saved product', async () => {
    const savedVariation = {
      ...makeVariation(),
      syncUnitPrice: false,
      syncCostPrice: false,
      syncPromoPrice: false,
    };
    const { result } = renderHook(() => {
      const [formData, setFormData] = useState<Partial<Product>>({
        name: 'Mesa',
        stock: 8,
        unitPrice: 120,
        hasVariations: false,
        variations: [savedVariation],
      });

      useProductFormSync({ formData, setFormData, isExistingProduct: true });
      return formData;
    });

    await waitFor(() => expect(result.current.variations?.[0]).toEqual(savedVariation));
  });
});

describe('product memory & allocation optimizations', () => {
  it('compares nested sync values without JSON serialization and short-circuits unchanged updates', () => {
    expect(areSyncValuesEqual({ a: 1, b: [2, { c: 'x' }] }, { b: [2, { c: 'x' }], a: 1 })).toBe(true);
    expect(areSyncValuesEqual({ a: 1, b: [2, { c: 'x' }] }, { a: 1, b: [2, { c: 'y' }] })).toBe(false);

    const syncedVariation: Variation = {
      ...makeVariation(),
      name: 'Mesa Azul',
      unitPrice: 120,
      costPrice: 55,
      promoPrice: undefined,
      syncPromoPrice: true,
    };

    const unchangedResult = computeSynchronizedParentVariations({
      formData: {
        name: 'Mesa',
        unitPrice: 120,
        costPrice: 55,
        variations: [syncedVariation],
      },
      parentName: 'Mesa',
      previousParentName: 'Mesa',
      parentNameChanged: false,
    });
    expect(unchangedResult).toBeNull();
  });

  it('returns null from buildSimpleVariationInheritedPatch when no inherited value changed', () => {
    const variation: Variation = {
      id: 'v-1',
      name: 'Mesa',
      sku: 'SKU-1',
      title: 'Mesa',
      marketplaceTitle: 'Mesa',
      barcode: '123',
      stock: 5,
      unitPrice: 100,
      promoPrice: 90,
      costPrice: 40,
      condition: 'novo',
      description: 'Desc',
      width: 10,
      height: 20,
      depth: 30,
      weight: 5,
      ipiPercent: 0,
      ipiType: 'percentage',
      freightCost: 0,
      freightType: 'fixed',
      finalPurchasePrice: 0,
      minStock: 1,
      leadTime: 0,
      avgMonthlySales: 0,
      classification: undefined,
      fiscal: { ncm: '94032000' },
      technicalValues: {},
      attributes: [],
      images: ['https://img.test/a.jpg'],
      active: true,
    };

    const formData: Partial<Product> = {
      name: 'Mesa',
      title: 'Mesa',
      marketplaceTitle: 'Mesa',
      barcode: '123',
      stock: 5,
      unitPrice: 100,
      promoPrice: 90,
      costPrice: 40,
      condition: 'novo',
      description: 'Desc',
      width: 10,
      height: 20,
      depth: 30,
      weight: 5,
      ipiPercent: 0,
      ipiType: 'percentage',
      freightCost: 0,
      freightType: 'fixed',
      finalPurchasePrice: 0,
      minStock: 1,
      leadTime: 0,
      avgMonthlySales: 0,
      fiscal: { ncm: '94032000' },
      technicalValues: {},
      images: ['https://img.test/a.jpg'],
      hasVariations: false,
      variations: [variation],
    };

    expect(buildSimpleVariationInheritedPatch(formData, variation)).toBeNull();
  });

  it('skips localStorage reads in notifySubscribers when idle or snapshot is supplied', () => {
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([{ id: 'p-1', deleted: false }]));
    getItemSpy.mockClear();

    notifySubscribers();
    expect(getItemSpy).not.toHaveBeenCalled();

    const listener = vi.fn();
    const snapshot = [{ id: 'p-2', deleted: false }] as Product[];
    const unsubscribe = subscribeToProducts(listener, true);
    listener.mockClear();
    getItemSpy.mockClear();

    notifySubscribers(snapshot);
    expect(getItemSpy).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledWith(snapshot);

    unsubscribe();
    getItemSpy.mockRestore();
  });

  it('produces identical canonical dirty-check strings regardless of key order', () => {
    const first = serializeProductFormForDirtyCheck({
      name: 'Cadeira',
      unitPrice: 150,
      fiscal: { cest: '123', ncm: '94013000' },
    });
    const second = serializeProductFormForDirtyCheck({
      fiscal: { ncm: '94013000', cest: '123' },
      unitPrice: 150,
      name: 'Cadeira',
    });

    expect(first).toBe(second);
  });
});
