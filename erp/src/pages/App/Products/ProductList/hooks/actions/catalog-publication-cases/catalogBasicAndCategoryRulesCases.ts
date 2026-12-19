import { expect, it } from 'vitest';
import type Product from '@/pages/types/product.type';
import { validateCatalogPublication } from '../useProductsCatalogActions';

export function registerCatalogBasicAndCategoryRulesCases(): void {
  it('exige a característica condicional quando qualquer uma das alternativas é verdadeira', () => {
    const product: Partial<Product> = {
      id: 'prod-alternatives', name: 'Cômoda', description: 'Cômoda', status: 'hidden',
      unitPrice: 100, images: ['https://example.com/foto.jpg'], categoryIds: ['cat'],
      width: 50, height: 50, depth: 50,
      selectedCharacteristicIds: ['doors', 'drawers', 'handle'],
      activeCharacteristicIds: ['doors', 'drawers', 'handle'],
      technicalValues: { 'Quantidade de portas': 0, 'Quantidade de gavetas': 2, 'Tipo(s) de puxador': '' },
    };
    const requirements = [
      { id: 'doors', name: 'Quantidade de portas', dataType: 'integer', categoryIds: ['cat'] },
      { id: 'drawers', name: 'Quantidade de gavetas', dataType: 'integer', categoryIds: ['cat'] },
      { id: 'handle', name: 'Tipo(s) de puxador', dataType: 'radio', categoryIds: ['cat'],
        dependency: { referenceAttributeId: 'doors', operator: 'greater_than', value: '0' },
        dependencyAlternatives: [{ referenceAttributeId: 'drawers', operator: 'greater_than', value: '0' }] },
    ];
    const visible = validateCatalogPublication(product, undefined, false, requirements);
    expect(visible.errorMessage).toContain('Tipo(s) de puxador');
    const hidden = validateCatalogPublication({ ...product, technicalValues: {
      'Quantidade de portas': 0, 'Quantidade de gavetas': 0, 'Tipo(s) de puxador': '',
    } }, undefined, false, requirements);
    expect(hidden.errorMessage ?? '').not.toContain('Tipo(s) de puxador');
  });
  it('bloqueia publicação de produto em rascunho', () => {
    const draftProduct: Partial<Product> = {
      id: 'prod-draft',
      description: 'Produto Rascunho',
      isDraft: true,
      status: 'draft',
      unitPrice: 100,
      images: ['https://example.com/foto.jpg'],
      categoryIds: ['cat-1'],
      width: 50,
      height: 50,
      depth: 50,
    };

    const result = validateCatalogPublication(draftProduct as Product);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toContain('rascunho');
  });

  it('bloqueia publicação de produto sem conformidade de campos obrigatórios (sem fotos, sem dimensões)', () => {
    const incompleteProduct: Partial<Product> = {
      id: 'prod-incomplete',
      name: 'Produto Incompleto',
      description: 'Produto Incompleto',
      isDraft: false,
      status: 'hidden',
      unitPrice: 150,
      images: [], // Sem foto!
      categoryIds: ['cat-1'],
      width: 0, // Sem dimensões!
      height: 0,
      depth: 0,
    };

    const result = validateCatalogPublication(incompleteProduct as Product);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toContain('Não foi possível publicar no Catálogo Digital.');
    expect(result.errorMessage).toContain('Campos obrigatórios pendentes:');
    expect(result.errorMessage).toContain('• Pelo menos uma foto deve ser adicionada.');
    expect(result.errorMessage).toContain('• Ative pelo menos uma dimensão física (altura, largura, profundidade ou comprimento)');
  });

  it('aprova publicação quando produto atende a todos os requisitos do catálogo', () => {
    const validProduct: Partial<Product> = {
      id: 'prod-complete',
      name: 'Mesa de Jantar 6 Lugares',
      title: 'Mesa de Jantar 6 Lugares',
      description: 'Mesa de Jantar 6 Lugares em Madeira Maciça',
      isDraft: false,
      status: 'hidden',
      unitPrice: 1200,
      images: ['https://example.com/mesa.jpg'],
      categoryIds: ['cat-mesas'],
      width: 160,
      height: 80,
      depth: 90,
      weight: 30,
      technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Dora' },
    };

    const result = validateCatalogPublication(validProduct as Product);
    expect(result.isValid).toBe(true);
    expect(result.errorMessage).toBeUndefined();
  });

  it('respeita aplicações opcionais de dimensões e peso de uma categoria', () => {
    const product: Partial<Product> = {
      id: 'kit-optional',
      name: 'Conjunto',
      description: 'Conjunto de móveis',
      status: 'hidden',
      unitPrice: 100,
      images: ['https://example.com/conjunto.jpg'],
      categoryIds: ['cat-kit'],
      technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Dora' },
      selectedCharacteristicIds: [],
      activeCharacteristicIds: [],
    };
    const requirements = [
      { id: 'depth', name: 'Profundidade total', groupId: 'dimensions', categoryApplications: [{ categoryId: 'cat-kit', application: 'optional' as const }] },
      { id: 'weight', name: 'Peso', groupId: 'weight', categoryApplications: [{ categoryId: 'cat-kit', application: 'optional' as const }] },
    ];
    expect(validateCatalogPublication(product, undefined, false, requirements).isValid).toBe(true);
    const requiredDepth = [{ ...requirements[0], categoryApplications: [{ categoryId: 'cat-kit', application: 'required' as const }] }, requirements[1]];
    expect(validateCatalogPublication(product, undefined, false, requiredDepth).errorMessage)
      .toContain('Profundidade total');
  });

  it('não exige peso nem características de portas no Catálogo mesmo com metadados legados obrigatórios', () => {
    const product: Partial<Product> = {
      id: 'product-legacy-category-requirements',
      name: 'Mesa de Jantar',
      description: 'Mesa de jantar em madeira',
      status: 'hidden',
      unitPrice: 1200,
      images: ['https://example.com/mesa.jpg'],
      categoryIds: ['cat-mesas'],
      width: 160,
      height: 80,
      depth: 90,
      selectedCharacteristicIds: ['legacy-brand', 'legacy-model-line', 'legacy-weight'],
      activeCharacteristicIds: ['legacy-brand', 'legacy-model-line', 'legacy-weight'],
      technicalValues: {},
    };
    const requirements = [
      'Marca', 'Modelo/Linha', 'Peso', 'Quantidade de portas', 'Tipo de portas', 'Material das portas',
    ].map((name) => ({
      id: `legacy-${name}`,
      name,
      active: true,
      requiredForCategory: true,
      requiredCategoryIds: ['cat-mesas'],
      requiredProductCategoryIds: ['cat-mesas'],
      categoryIds: ['cat-mesas'],
      categoryApplications: [{ categoryId: 'cat-mesas', application: 'required' as const }],
    }));

    const result = validateCatalogPublication(product as Product, undefined, false, requirements);

    expect(result.isValid).toBe(true);
    expect(result.errorMessage).toBeUndefined();
  });

  it('aplica a obrigatoriedade de categoria somente à publicação no Catálogo Digital', () => {
    const product: Partial<Product> = {
      id: 'prod-category-required',
      name: 'Mesa de Jantar',
      description: 'Mesa de jantar de madeira',
      status: 'hidden',
      unitPrice: 1200,
      images: ['https://example.com/mesa.jpg'],
      categoryIds: ['cat-mesas'],
      width: 160,
      height: 80,
      depth: 90,
      weight: 30,
      technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Dora' },
    };
    const requirements = [
      { name: 'Acabamento', categoryApplications: [], requiredCategoryIds: ['cat-mesas'] },
    ];

    const result = validateCatalogPublication(product as Product, undefined, false, requirements);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toContain('Acabamento');

    const completedResult = validateCatalogPublication(
      { ...product, technicalValues: { ...product.technicalValues, Acabamento: 'Laca' } } as Product,
      undefined,
      false,
      requirements
    );
    expect(completedResult.isValid).toBe(true);
  });

  it('valida o requisito do Catálogo mesmo quando a aplicação no formulário da Categoria é indisponível', () => {
    const product: Partial<Product> = {
      id: 'prod-unavailable-catalog-required',
      name: 'Mesa de Jantar',
      description: 'Mesa de jantar de madeira',
      status: 'hidden',
      unitPrice: 1200,
      images: ['https://example.com/mesa.jpg'],
      categoryIds: ['cat-mesas'],
      width: 160,
      height: 80,
      depth: 90,
      technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Dora' },
    };
    const requirements = [{
      id: 'finish',
      name: 'Acabamento',
      active: false,
      groupId: 'group-finish',
      categoryApplications: [{ categoryId: 'cat-mesas', application: 'unavailable' as const }],
      unavailableCategoryIds: ['cat-mesas'],
      requiredCategoryIds: ['cat-mesas'],
    }];

    const missing = validateCatalogPublication(product as Product, undefined, false, requirements);
    expect(missing.isValid).toBe(false);
    expect(missing.errorMessage).toContain('Acabamento');

    const filled = validateCatalogPublication(
      { ...product, technicalValues: { ...product.technicalValues, Acabamento: 'Laca' } } as Product,
      undefined,
      false,
      requirements
    );
    expect(filled.isValid).toBe(true);
  });

  it('não trata uma característica obrigatória só no formulário como requisito do Catálogo', () => {
    const product: Partial<Product> = {
      id: 'prod-entry-required-only',
      name: 'Mesa de Jantar',
      description: 'Mesa de jantar de madeira',
      status: 'hidden',
      unitPrice: 1200,
      images: ['https://example.com/mesa.jpg'],
      categoryIds: ['cat-mesas'],
      width: 160,
      height: 80,
      depth: 90,
      technicalValues: { Marca: 'Morante', 'Modelo/Linha': 'Dora' },
    };
    const requirements = [{
      id: 'finish-entry-only',
      name: 'Acabamento',
      categoryApplications: [{ categoryId: 'cat-mesas', application: 'required' as const }],
      requiredProductCategoryIds: ['cat-mesas'],
    }];

    const result = validateCatalogPublication(product as Product, undefined, false, requirements);
    expect(result.isValid).toBe(true);
  });
}
