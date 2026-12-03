import { describe, expect, it } from 'vitest';
import {
  applyProductCatalogStatusChange,
  applyProductErpActiveChange,
  applyVariationCatalogStatusChange,
  applyVariationErpActiveChange,
  buildSavedProductSchemaInput,
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariations,
  isMultiVariationSaveResultProduct,
  isSaveResultVariationCatalogPublished,
  isSaveResultVariationErpActive,
  resolveSaveResultVariationLabel,
  resolveSaveResultVariationPrice,
} from '../../../../../shared-utils/productSaveResultRules';
import { savedProductFormSchema } from '../../../../../shared-utils/productDomainValidation';

const baseMultiProduct = {
  id: 'prod-1',
  name: 'Cozinha Modulada 6 Peças Vollare New',
  description: 'Cozinha completa com 6 módulos.',
  active: true,
  status: 'hidden',
  isCombo: true,
  itemType: 'composition',
  hasVariations: true,
  unitPrice: 2474,
  categoryIds: ['cat-cozinhas'],
  width: 240,
  height: 210,
  depth: 52,
  images: ['https://example.com/cozinha.jpg'],
  technicalValues: { Marca: 'Fiorello', 'Modelo/Linha': 'Vollare New' },
  variations: [
    {
      id: 'var-1',
      sku: '000002-COMP-01',
      name: 'Preto',
      active: true,
      status: 'hidden',
      unitPrice: 2474,
      syncUnitPrice: true,
      images: ['https://example.com/preto.jpg'],
      attributes: [{ name: 'Cor', value: 'Preto' }],
    },
    {
      id: 'var-2',
      sku: '000002-COMP-02',
      name: 'Freijó/Off White',
      active: false,
      status: 'published',
      unitPrice: 2599,
      syncUnitPrice: false,
      images: [],
      attributes: [{ name: 'Cor', value: 'Freijó/Off White' }],
    },
  ],
};

describe('productSaveResultRules', () => {
  it('identifica modo por variação apenas quando há 2 ou mais variações utilizáveis', () => {
    expect(isMultiVariationSaveResultProduct(baseMultiProduct)).toBe(true);
    expect(
      isMultiVariationSaveResultProduct({
        ...baseMultiProduct,
        variations: [baseMultiProduct.variations[0]],
      })
    ).toBe(false);
    expect(
      isMultiVariationSaveResultProduct({
        ...baseMultiProduct,
        variations: [
          baseMultiProduct.variations[0],
          { ...baseMultiProduct.variations[1], deleted: true },
        ],
      })
    ).toBe(false);
    expect(
      isMultiVariationSaveResultProduct({
        ...baseMultiProduct,
        variations: [
          baseMultiProduct.variations[0],
          { ...baseMultiProduct.variations[1], mergedToVariationId: 'var-1' },
        ],
      })
    ).toBe(false);
  });

  it('alterna ativação ERP apenas na variação alvo e recalcula active do pai', () => {
    const activatedSecond = applyVariationErpActiveChange(baseMultiProduct, 'var-2', true);
    expect(activatedSecond.active).toBe(true);
    expect(activatedSecond.variations.map((v) => v.active)).toEqual([true, true]);

    const deactivatedFirst = applyVariationErpActiveChange(activatedSecond, 'var-1', false);
    expect(deactivatedFirst.active).toBe(true);
    expect(deactivatedFirst.variations.map((v) => v.active)).toEqual([false, true]);

    const allInactive = applyVariationErpActiveChange(deactivatedFirst, 'var-2', false);
    expect(allInactive.active).toBe(false);
    expect(allInactive.variations.map((v) => v.active)).toEqual([false, false]);
  });

  it('impede ativação ERP em produto Salvados/Usados mesmo por variação', () => {
    const salvado = { ...baseMultiProduct, productKind: 'salvado', active: false };
    expect(isSaveResultVariationErpActive(salvado, salvado.variations[0])).toBe(false);
    const updated = applyVariationErpActiveChange(salvado, 'var-1', true);
    expect(updated.active).toBe(false);
    expect(updated.variations[0].active).toBe(false);
  });

  it('alterna publicação no catálogo por variação e recalcula status do pai', () => {
    const allPublished = applyVariationCatalogStatusChange(baseMultiProduct, 'var-1', 'published');
    expect(allPublished.status).toBe('published');
    expect(allPublished.variations.map((v) => v.status)).toEqual(['published', 'published']);

    const onePublished = applyVariationCatalogStatusChange(allPublished, 'var-2', 'hidden');
    expect(onePublished.status).toBe('published');
    expect(isSaveResultVariationCatalogPublished(onePublished.variations[0])).toBe(true);
    expect(isSaveResultVariationCatalogPublished(onePublished.variations[1])).toBe(false);

    const allHidden = applyVariationCatalogStatusChange(onePublished, 'var-1', 'hidden');
    expect(allHidden.status).toBe('hidden');
  });

  it('sincroniza variação simples ao alternar controles únicos de ERP ou Catálogo', () => {
    const simpleProduct = {
      ...baseMultiProduct,
      isCombo: false,
      hasVariations: false,
      variations: [{ ...baseMultiProduct.variations[0], active: true, status: 'hidden' }],
    };
    const deactivated = applyProductErpActiveChange(simpleProduct, false);
    expect(deactivated.active).toBe(false);
    expect(deactivated.variations[0].active).toBe(false);

    const published = applyProductCatalogStatusChange(deactivated, 'published');
    expect(published.status).toBe('published');
    expect(published.variations[0].status).toBe('published');
  });

  it('resolve rótulo, preço efetivo e prontidão de catálogo por variação', () => {
    const variations = getSaveResultVariations(baseMultiProduct);
    expect(resolveSaveResultVariationLabel(baseMultiProduct, variations[0], 0)).toBe(
      'Cozinha Modulada 6 Peças Vollare New Preto'
    );
    expect(resolveSaveResultVariationPrice(baseMultiProduct, variations[0])).toBe(2474);
    expect(resolveSaveResultVariationPrice(baseMultiProduct, variations[1])).toBe(2599);

    const ready = evaluateSaveResultVariationCatalogReadiness(
      baseMultiProduct,
      variations[0],
      [{ name: 'Modelo/Linha', requiredCategoryIds: ['cat-cozinhas'] }]
    );
    expect(ready.isValid).toBe(true);

    const blocked = evaluateSaveResultVariationCatalogReadiness(
      { ...baseMultiProduct, images: [] },
      variations[1],
      [{ name: 'Modelo/Linha', requiredCategoryIds: ['cat-cozinhas'] }]
    );
    expect(blocked.isValid).toBe(false);
    expect(blocked.missingItems.length).toBeGreaterThan(0);
  });

  it('normaliza payload carregado do banco antes de validar em savedProductFormSchema', () => {
    const mobileDbProduct = {
      ...baseMultiProduct,
      width: null,
      promoPrice: null,
      variations: [
        {
          id: 'var-virtual',
          sku: '000001-01',
          name: 'Padrão',
          stock: null,
          unitPrice: 150,
          active: true,
          attributes: {},
          width: null,
        },
      ],
    };

    const parsed = savedProductFormSchema.safeParse(
      buildSavedProductSchemaInput(mobileDbProduct as any)
    );
    expect(parsed.success).toBe(true);
  });
});
