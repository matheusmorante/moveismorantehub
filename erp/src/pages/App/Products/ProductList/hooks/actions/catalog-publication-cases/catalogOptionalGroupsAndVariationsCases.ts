import { expect, it } from 'vitest';
import type Product from '@/pages/types/product.type';
import {
  HML_FISCAL_TEST_ORDER_MARKER,
  TEST_PRODUCT_CATALOG_PUBLICATION_ERROR,
} from '@/pages/utils/hmlTestData';
import { validateCatalogPublication } from '../useProductsCatalogActions';

export function registerCatalogOptionalGroupsAndVariationsCases(): void {
  it('cobra características opcionais ativadas e ignora dependências ocultas', () => {
    const product: Partial<Product> = {
      id: 'prod-optional-group',
      name: 'Cômoda',
      description: 'Cômoda de madeira',
      status: 'hidden',
      unitPrice: 1200,
      images: ['https://example.com/comoda.jpg'],
      categoryIds: ['cat-comodas'],
      width: 80,
      height: 90,
      depth: 45,
      weight: 30,
      selectedCharacteristicIds: ['drawer-quantity', 'drawer-runner'],
      activeCharacteristicIds: ['drawer-quantity', 'drawer-runner'],
      technicalValues: {
        Marca: 'Morante',
        'Modelo/Linha': 'Matriz',
        'Quantidade de gavetas': 2,
        'Tipo de corrediça': '',
      },
    };
    const requirements = [
      {
        id: 'drawer-quantity', name: 'Quantidade de gavetas', groupId: 'drawers', dataType: 'integer',
        categoryIds: ['cat-comodas'],
      },
      {
        id: 'drawer-runner',
        name: 'Tipo de corrediça',
        groupId: 'drawers',
        dataType: 'radio',
        categoryIds: ['cat-comodas'],
        dependency: {
          referenceAttributeId: 'drawer-quantity',
          operator: 'greater_than',
          value: '1',
        },
      },
      {
        id: 'drawer-material', name: 'Material das gavetas', groupId: 'drawers', dataType: 'radio',
        categoryIds: ['cat-comodas'],
      },
    ];
    const characteristicGroups = [{ id: 'drawers' }];

    const inactiveGroup = validateCatalogPublication(
      {
        ...product,
        selectedCharacteristicIds: [],
        activeCharacteristicIds: [],
        technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Dora' },
      } as Product,
      undefined,
      false,
      requirements,
      { characteristicGroups }
    );
    expect(inactiveGroup.isValid).toBe(true);

    const missing = validateCatalogPublication(
      product as Product,
      undefined,
      false,
      requirements,
      { characteristicGroups }
    );
    expect(missing.isValid).toBe(false);
    expect(missing.errorMessage).toContain('Tipo de corrediça');
    expect(missing.errorMessage).not.toContain('Material das gavetas');

    const dependencyHidden = validateCatalogPublication(
      {
        ...product,
        technicalValues: {
          ...product.technicalValues,
          'Quantidade de gavetas': 1,
          'Tipo de corrediça': '',
        },
      } as Product,
      undefined,
      false,
      requirements,
      { characteristicGroups }
    );
    expect(dependencyHidden.isValid).toBe(true);

    const notInform = validateCatalogPublication(
      {
        ...product,
        technicalValues: {
          ...product.technicalValues,
          'Quantidade de gavetas': 2,
          'Tipo de corrediça': 'Não informar',
        },
      } as Product,
      undefined,
      false,
      requirements,
      { characteristicGroups }
    );
    expect(notInform.isValid).toBe(false);
    expect(notInform.errorMessage).toContain('Tipo de corrediça');

    const otherOptionalCharacteristicsRemainOff = validateCatalogPublication(
      {
        ...product,
        selectedCharacteristicIds: [],
        activeCharacteristicIds: [],
        technicalValues: {
          ...product.technicalValues,
          'Quantidade de gavetas': 2,
          'Tipo de corrediça': 'Correr',
          'Material das gavetas': '',
        },
      } as Product,
      undefined,
      false,
      requirements,
      { characteristicGroups }
    );
    expect(otherOptionalCharacteristicsRemainOff.isValid).toBe(true);

    const requiredCharacteristicDoesNotRequireItsWholeGroup = validateCatalogPublication(
      {
        ...product,
        selectedCharacteristicIds: [],
        activeCharacteristicIds: [],
        technicalValues: {
          ...product.technicalValues,
          'Quantidade de gavetas': 2,
          'Tipo de corrediça': 'Correr',
          'Material das gavetas': '',
        },
      } as Product,
      undefined,
      false,
      [
        { ...requirements[0], requiredProductCategoryIds: ['cat-comodas'] },
        requirements[1],
        requirements[2],
      ],
      { characteristicGroups }
    );
    expect(requiredCharacteristicDoesNotRequireItsWholeGroup.isValid).toBe(true);

    const entryRequiredCharacteristic = validateCatalogPublication(
      {
        ...product,
        selectedCharacteristicIds: [],
        activeCharacteristicIds: [],
        technicalValues: {
          ...product.technicalValues,
          'Quantidade de gavetas': '',
          'Tipo de corrediça': '',
          'Material das gavetas': '',
        },
      } as Product,
      undefined,
      false,
      [
        { ...requirements[0], requiredProductCategoryIds: ['cat-comodas'] },
        requirements[1],
        requirements[2],
      ],
      { characteristicGroups }
    );
    expect(entryRequiredCharacteristic.isValid).toBe(true);
    expect(entryRequiredCharacteristic.errorMessage).toBeUndefined();

    const zeroDoorDrawerQuantity = validateCatalogPublication(
      {
        ...product,
        selectedCharacteristicIds: [],
        activeCharacteristicIds: [],
        technicalValues: {
          ...product.technicalValues,
          'Quantidade de gavetas': 0,
          'Tipo de corrediça': '',
          'Material das gavetas': '',
        },
      } as Product,
      undefined,
      false,
      [
        { ...requirements[0], requiredProductCategoryIds: ['cat-comodas'] },
        requirements[1],
        requirements[2],
      ],
      { characteristicGroups }
    );
    expect(zeroDoorDrawerQuantity.isValid).toBe(true);
  });

  it('valida a característica variável da categoria em cada variação publicada', () => {
    const product: Partial<Product> = {
      id: 'prod-variation-required',
      name: 'Mesa de Jantar',
      description: 'Mesa de jantar de madeira',
      status: 'hidden',
      hasVariations: true,
      unitPrice: 1200,
      images: ['https://example.com/mesa.jpg'],
      categoryIds: ['cat-mesas'],
      width: 160,
      height: 80,
      depth: 90,
      weight: 30,
      variableTechnicalFields: ['Modelo/Linha'],
      technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Matriz' },
      variations: [
        { id: 'var-1', active: true, technicalValues: { 'Modelo/Linha': 'Linha A' } },
        { id: 'var-2', active: true, technicalValues: { 'Modelo/Linha': '' } },
      ] as any,
    };
    const requirements = [
      { name: 'Modelo', requiredCategoryIds: ['cat-mesas'] },
    ];

    const productResult = validateCatalogPublication(product as Product, undefined, false, requirements);
    expect(productResult.isValid).toBe(false);
    expect(productResult.errorMessage).toContain('Modelo');

    const variationResult = validateCatalogPublication(
      product as Product,
      product.variations?.[1],
      true,
      requirements
    );
    expect(variationResult.isValid).toBe(false);

    const completedProductResult = validateCatalogPublication(
      {
        ...product,
        variations: product.variations?.map((variation, index) =>
          index === 1 ? { ...variation, technicalValues: { 'Modelo/Linha': 'Linha B' } } : variation
        ),
      } as Product,
      undefined,
      false,
      requirements
    );
    expect(completedProductResult.isValid).toBe(true);
  });

  it('bloqueia publicação de produto fiscal de teste mesmo quando atende aos requisitos do catálogo', () => {
    const testProduct: Partial<Product> = {
      id: 'prod-test',
      code: 'NFEHML26P1',
      name: 'Produto de Teste Fiscal',
      description: 'Item sintético de homologação',
      observations: `Fixture ${HML_FISCAL_TEST_ORDER_MARKER}`,
      isDraft: false,
      status: 'hidden',
      unitPrice: 150,
      images: ['https://example.com/teste.jpg'],
      categoryIds: ['cat-1'],
      width: 50,
      height: 50,
      depth: 50,
    };

    const result = validateCatalogPublication(testProduct as Product);
    expect(result).toEqual({ isValid: false, errorMessage: TEST_PRODUCT_CATALOG_PUBLICATION_ERROR });
  });
}
