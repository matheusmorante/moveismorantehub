import { expect, it, vi } from 'vitest';
import { saveMobileProduct } from '../../products/mobileProductMutationService';
import { fetchRequiredProductCategoryAttributes } from '../../../../../../../shared-utils/productCategoryRequiredAttributes';

export type SaveMobileProductCaseContext = {
  mocks: Record<string, any>;
  getQuery: () => any;
};

export function registerSavePricingCompositionAndMetaCases({
  mocks,
  getQuery,
}: SaveMobileProductCaseContext) {
  it('rejeita ACK versionado de outro produto sem avançar a versão local', async () => {
    const requestedProductId = '123e4567-e89b-42d3-a456-426614174050';
    mocks.rpc.mockResolvedValueOnce({
      data: [
        {
          product_id: '123e4567-e89b-42d3-a456-426614174099',
          updated_at: '2026-10-24T12:30:01+00:00',
        },
      ],
      error: null,
    });

    await expect(
      saveMobileProduct(
        {
          id: requestedProductId,
          updated_at: '2026-10-24T12:20:00+00:00',
          operationId: '123e4567-e89b-42d3-a456-426614174051',
          name: 'Rascunho editado',
          itemType: 'product',
          isDraft: true,
          variations: [{ id: 'new_TESTE-01', sku: 'TESTE-01', name: 'Rascunho editado' }],
          images: [],
          categoryIds: [],
        },
        { returnVersionAcknowledgement: true }
      )
    ).rejects.toThrow(/produto diferente do solicitado/i);
  });

  it('preserva promoção e custos próprios/herdados ao salvar um rascunho de família', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174000';
    const variationId = '123e4567-e89b-42d3-a456-426614174002';
    const inheritedCostVariationId = '123e4567-e89b-42d3-a456-426614174003';
    getQuery().in.mockImplementation((column: string) =>
      Promise.resolve({
        data:
          column === 'id'
            ? [
                { id: variationId, cost_price: 31 },
                { id: inheritedCostVariationId, cost_price: 22 },
              ]
            : [],
        error: null,
      })
    );

    await saveMobileProduct({
      id: productId,
      updated_at: '2026-10-24T12:20:00+00:00',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD',
      name: 'Produto de teste',
      itemType: 'product',
      isDraft: true,
      unitPrice: '100,00',
      promoPrice: '80,00',
      discountPercent: '20',
      discountFixed: '20,00',
      costPrice: '50,00',
      hasVariations: true,
      variations: [
        {
          id: variationId,
          name: 'Produto Azul',
          sku: 'PROD-01',
          cost_price: 12,
          attributes: [{ name: 'Cor', value: 'Azul' }],
          syncUnitPrice: true,
          syncPromoPrice: false,
          price: '100,00',
          promoPrice: '65,00',
          syncCostPrice: false,
          costPrice: '40,00',
          comboItems: [],
        },
        {
          id: inheritedCostVariationId,
          name: 'Produto Verde',
          sku: 'PROD-02',
          cost_price: 14,
          syncUnitPrice: true,
          syncPromoPrice: true,
          syncCostPrice: true,
          price: '100,00',
          promoPrice: '80,00',
          costPrice: '50,00',
          comboItems: [],
        },
      ],
      images: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    expect(parameters.p_variations[0]).toMatchObject({
      price: 100,
      promo_price: 65,
      cost_price: 31,
      use_parent_price: true,
      use_parent_promo_price: false,
    });
    expect(parameters.p_product.is_draft).toBe(true);
    expect(parameters.p_product.technical_specs.draftProduct).not.toHaveProperty('discountPercent');
    expect(parameters.p_product.technical_specs.draftProduct).not.toHaveProperty('discountFixed');
    expect(parameters.p_product.technical_specs.draftProduct).toMatchObject({
      unitPrice: '100,00',
      promoPrice: '80,00',
    });
    expect(parameters.p_variations[1]).toMatchObject({
      price: 100,
      promo_price: 80,
      cost_price: 22,
      use_parent_price: true,
      use_parent_promo_price: true,
      status: 'draft',
      active: false,
    });
    expect(getQuery().select).toHaveBeenCalledWith('id, cost_price');
    expect(parameters.p_product.technical_specs.variationDetails[0]).toMatchObject({
      syncUnitPrice: true,
      syncPromoPrice: false,
      syncCostPrice: false,
      promoPrice: '65,00',
      costPrice: '40,00',
    });
  });

  it('mantém custo próprio de variação nova no snapshot sem inicializar o CMPM', async () => {
    await saveMobileProduct({
      id: '123e4567-e89b-42d3-a456-426614174000',
      updated_at: '2026-10-24T12:20:00+00:00',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD',
      name: 'Produto de teste',
      itemType: 'product',
      unitPrice: '100,00',
      costPrice: '50,00',
      variations: [
        {
          id: 'new_PROD-01',
          name: 'Produto Azul',
          sku: 'PROD-01',
          syncCostPrice: false,
          costPrice: '40,00',
          comboItems: [],
        },
      ],
      images: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    expect(parameters.p_variations[0].cost_price).toBeNull();
    expect(parameters.p_product.technical_specs.variationDetails[0]).toMatchObject({
      syncCostPrice: false,
      costPrice: '40,00',
    });
  });

  it('preserva CMPM de variação composta sem serializar o saldo calculado', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174010';
    const variationId = '123e4567-e89b-42d3-a456-426614174012';
    getQuery().in.mockImplementation((column: string) =>
      Promise.resolve({
        data: column === 'id' ? [{ id: variationId, cost_price: 27 }] : [],
        error: null,
      })
    );

    await saveMobileProduct({
      id: productId,
      updated_at: '2026-10-24T12:20:00+00:00',
      operationId: '123e4567-e89b-42d3-a456-426614174011',
      code: 'KIT',
      name: 'Kit de teste',
      itemType: 'composition',
      stock: 12,
      initialStock: 12,
      unitPrice: '200,00',
      costPrice: '90,00',
      hasVariations: true,
      variations: [
        {
          id: variationId,
          name: 'Kit Azul',
          sku: 'KIT-01',
          stock: 8,
          syncCostPrice: false,
          costPrice: '55,00',
          comboItems: [
            {
              productId: '123e4567-e89b-42d3-a456-426614174020',
              quantity: 2,
              stock: 8,
            },
          ],
        },
      ],
      images: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    expect(parameters.p_variations[0].cost_price).toBe(27);
    expect(parameters.p_variations[0]).not.toHaveProperty('stock');
    expect(parameters.p_product).not.toHaveProperty('stock');
    expect(parameters.p_product).not.toHaveProperty('initial_stock');
    expect(parameters.p_variations[0].combo_items).toEqual([
      expect.objectContaining({
        productId: '123e4567-e89b-42d3-a456-426614174020',
        quantity: 2,
        stock: 8,
      }),
    ]);
    expect(parameters.p_product.technical_specs.variationDetails[0]).toMatchObject({
      syncCostPrice: false,
      costPrice: '55,00',
    });
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('stock');
    expect(mocks.from).not.toHaveBeenCalledWith('inventory_moves');
  });

  it('persiste override variável vazio em technical_specs e remove atributo vazio da linha', async () => {
    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD',
      name: 'Produto de teste',
      itemType: 'product',
      productKind: 'normal',
      variableTechnicalFields: ['Cor'],
      variations: [
        {
          id: 'new_PROD-01',
          name: 'Produto de teste',
          sku: 'PROD-01',
          attributes: [],
          technicalValues: { Cor: '' },
          comboItems: [],
        },
      ],
      images: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    const variationId = parameters.p_variations[0].id;
    expect(parameters.p_variations[0].attributes).toEqual([]);
    expect(parameters.p_product.technical_specs.variationDetails).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: variationId, technicalValues: { Cor: '' } }),
      ])
    );
  });

  it('salva valores técnicos próprios distintos sob o UUID de cada variação', async () => {
    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD',
      name: 'Armario',
      itemType: 'product',
      productKind: 'normal',
      variableTechnicalFields: ['Cor'],
      hasVariations: true,
      variations: [
        {
          id: '123e4567-e89b-42d3-a456-426614174002',
          name: 'Armario Azul',
          sku: 'PROD-01',
          attributes: [{ name: 'Cor', value: 'Azul', showName: false }],
          technicalValues: { Cor: 'Azul' },
          comboItems: [],
        },
        {
          id: '123e4567-e89b-42d3-a456-426614174003',
          name: 'Armario Verde',
          sku: 'PROD-02',
          attributes: [{ name: 'Cor', value: 'Verde', showName: false }],
          technicalValues: { Cor: 'Verde' },
          comboItems: [],
        },
      ],
      images: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    const valuesById = Object.fromEntries(
      parameters.p_product.technical_specs.variationDetails.map((variation: any) => [
        variation.id,
        variation.technicalValues?.Cor,
      ])
    );

    expect(parameters.p_variations.map((variation: any) => variation.id)).toEqual([
      '123e4567-e89b-42d3-a456-426614174002',
      '123e4567-e89b-42d3-a456-426614174003',
    ]);
    expect(valuesById).toEqual({
      '123e4567-e89b-42d3-a456-426614174002': 'Azul',
      '123e4567-e89b-42d3-a456-426614174003': 'Verde',
    });
  });

  it('preserva metadados de catálogo e descrições por canal ao editar um produto', async () => {
    await saveMobileProduct({
      id: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      updated_at: '2026-10-22T12:00:00.000Z',
      code: 'PROD',
      name: 'Produto atualizado',
      itemType: 'product',
      productKind: 'normal',
      status: 'hidden',
      metaTitle: 'Título SEO salvo',
      metaDescription: 'Resumo SEO salvo',
      seoDescription: 'Descrição SEO salva',
      ecommerceDescription: 'Descrição para e-commerce',
      whatsappDescription: 'Descrição para WhatsApp',
      ecommerce_template: 'Modelo e-commerce salvo',
      whatsapp_template: 'Modelo WhatsApp salvo',
      variations: [{ id: '123e4567-e89b-42d3-a456-426614174002', sku: 'PROD-01', name: 'Produto atualizado' }],
      images: [],
      categoryIds: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_product).toMatchObject({
      meta_title: 'Título SEO salvo',
      meta_description: 'Resumo SEO salvo',
      seo_description: 'Descrição SEO salva',
      ecommerce_description: 'Descrição para e-commerce',
      whatsapp_description: 'Descrição para WhatsApp',
      ecommerce_template: 'Modelo e-commerce salvo',
      whatsapp_template: 'Modelo WhatsApp salvo',
    });
  });

  it('usa categoryId como vínculo singular quando a lista não foi preenchida', async () => {
    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174050',
      operationId: '123e4567-e89b-42d3-a456-426614174051',
      code: 'PROD-SINGULAR',
      name: 'Produto com categoria singular',
      itemType: 'product',
      productKind: 'normal',
      categoryId: 'category-single',
      categoryIds: [],
      variations: [{ sku: 'PROD-SINGULAR-01' }],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_product.category_id).toBe('category-single');
    expect(parameters.p_category_ids).toEqual(['category-single']);
    expect(parameters.p_product).not.toHaveProperty('category');
  });

  it('preserva quantidades fracionárias localizadas dos componentes no produto e na variação composta', async () => {
    const component = {
      productId: '123e4567-e89b-42d3-a456-426614174010',
      variationId: '123e4567-e89b-42d3-a456-426614174011',
      quantity: '1,5',
      unitPrice: '12,50',
      stock: '20,5',
      description: 'Tecido azul',
    };

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174020',
      operationId: '123e4567-e89b-42d3-a456-426614174021',
      code: 'KIT',
      name: 'Kit composto',
      itemType: 'composition',
      productKind: 'normal',
      comboItems: [component],
      variations: [
        {
          id: '123e4567-e89b-42d3-a456-426614174022',
          name: 'Kit composto',
          sku: 'KIT-01',
          comboItems: [component],
        },
      ],
      images: [],
      categoryIds: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    const normalizedComponent = {
      productId: component.productId,
      variationId: component.variationId,
      quantity: 1.5,
      unitPrice: 12.5,
      stock: 20.5,
      description: component.description,
    };
    expect(parameters.p_product.combo_items).toEqual([normalizedComponent]);
    expect(parameters.p_variations[0].combo_items).toEqual([normalizedComponent]);
  });

  it('omite variationId nulo no payload de composição como no ERP', async () => {
    const component = {
      productId: '123e4567-e89b-42d3-a456-426614174050',
      variationId: null,
      quantity: 1,
      unitPrice: 12,
      stock: 5,
      description: 'Mesa sem variação própria',
    };

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174051',
      operationId: '123e4567-e89b-42d3-a456-426614174052',
      code: 'KIT-BASE',
      name: 'Kit base',
      itemType: 'composition',
      productKind: 'normal',
      comboItems: [component],
      variations: [{
        id: '123e4567-e89b-42d3-a456-426614174053',
        name: 'Kit base',
        sku: 'KIT-BASE-01',
        comboItems: [component],
      }],
      images: [],
      categoryIds: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    const normalizedComponent = {
      productId: component.productId,
      quantity: 1,
      unitPrice: 12,
      stock: 5,
      description: component.description,
    };
    expect(parameters.p_product.combo_items).toEqual([normalizedComponent]);
    expect(parameters.p_variations[0].combo_items).toEqual([normalizedComponent]);
  });

  it('mantém ingredientes exclusivos da variação fora do cadastro pai', async () => {
    const variationComponent = {
      productId: '123e4567-e89b-42d3-a456-426614174030',
      variationId: '123e4567-e89b-42d3-a456-426614174031',
      quantity: 2,
      unitPrice: 25,
      stock: 8,
      description: 'Cadeira azul',
    };

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174040',
      operationId: '123e4567-e89b-42d3-a456-426614174041',
      code: 'KIT-COR',
      name: 'Kit por cor',
      itemType: 'composition',
      productKind: 'normal',
      comboItems: [],
      variations: [{
        id: '123e4567-e89b-42d3-a456-426614174042',
        name: 'Kit por cor Azul',
        sku: 'KIT-COR-01',
        comboItems: [variationComponent],
      }],
      images: [],
      categoryIds: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_product.combo_items).toEqual([]);
    expect(parameters.p_variations[0].combo_items).toEqual([
      expect.objectContaining({
        productId: variationComponent.productId,
        variationId: variationComponent.variationId,
        quantity: 2,
      }),
    ]);
  });

}
