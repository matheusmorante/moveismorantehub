import { expect, it, vi } from 'vitest';
import { saveMobileProduct } from '../../products/mobileProductMutationService';
import { fetchRequiredProductCategoryAttributes } from '../../../../../../../shared-utils/productCategoryRequiredAttributes';

export type SaveMobileProductCaseContext = {
  mocks: Record<string, any>;
  getQuery: () => any;
};

export function registerSaveGalleryAndDraftVersionCases({
  mocks,
  getQuery,
}: SaveMobileProductCaseContext) {
  it('preserva Marca vazia ao limpar a característica, como no mapper ERP', async () => {
    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174010',
      operationId: '123e4567-e89b-42d3-a456-426614174011',
      code: 'PROD',
      name: 'Produto sem marca',
      itemType: 'product',
      productKind: 'normal',
      brand: '',
      categoryIds: [],
      variations: [
        {
          id: 'new_PROD-01',
          name: 'Produto sem marca',
          sku: 'PROD-01',
          attributes: [],
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_product.brand).toBe('');
  });

  it('limita fotos de família a 15 na RPC e nos detalhes técnicos, preservando a galeria pai', async () => {
    const parentImages = Array.from({ length: 18 }, (_, index) =>
      `https://images.test/parent-${index + 1}.webp`
    );
    const variationImages = Array.from({ length: 20 }, (_, index) =>
      `https://images.test/variation-${index + 1}.webp`
    );

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD-FOTOS',
      name: 'Produto com variações',
      itemType: 'product',
      hasVariations: true,
      variations: [
        { id: 'new_PROD-FOTOS-01', name: 'Azul', sku: 'PROD-FOTOS-01', images: variationImages, comboItems: [] },
        { id: 'new_PROD-FOTOS-02', name: 'Verde', sku: 'PROD-FOTOS-02', images: variationImages, comboItems: [] },
      ],
      images: parentImages,
      categoryIds: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    const expectedVariationImages = variationImages.slice(0, 15);

    expect(parameters.p_product.images).toEqual(parentImages);
    for (const row of parameters.p_product.technical_specs.variationDetails) {
      expect(row).not.toHaveProperty('images');
      expect(row).not.toHaveProperty('image_url');
      expect(row).not.toHaveProperty('imageUrl');
    }
    expect(parameters.p_variations.map((row: any) => row.image_url)).toEqual([
      expectedVariationImages.join(','),
      expectedVariationImages.join(','),
    ]);
  });

  it('preserva modo e fotos próprias ao salvar rascunho de família com uma variação provisória', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174000';
    const previousVersion = '2026-10-25T10:00:00.000Z';
    const acknowledgedVersion = '2026-10-25T10:00:01.000Z';
    const parentImages = ['https://images.test/parent.webp'];
    const variationImages = Array.from({ length: 18 }, (_, index) =>
      `https://images.test/provisional-${index + 1}.webp`
    );
    mocks.rpc.mockResolvedValueOnce({
      data: [{ product_id: productId, updated_at: acknowledgedVersion }],
      error: null,
    });

    const acknowledgement = await saveMobileProduct({
      id: productId,
      updated_at: previousVersion,
      clientProductId: productId,
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      saveUpdatedAt: '2026-10-25T10:00:00.500Z',
      code: 'PROD-RASCUNHO-FAMILIA',
      name: 'Produto com variações em rascunho',
      itemType: 'product',
      isDraft: true,
      status: 'draft',
      hasVariations: true,
      variations: [
        {
          id: 'new_PROD-RASCUNHO-FAMILIA-01',
          name: 'Azul',
          sku: 'PROD-RASCUNHO-FAMILIA-01',
          images: variationImages,
          comboItems: [],
        },
      ],
      images: parentImages,
      categoryIds: [],
    }, { returnVersionAcknowledgement: true });

    const parameters = mocks.rpc.mock.calls[0][1];
    const expectedVariationImages = variationImages.slice(0, 15);

    expect(acknowledgement).toEqual({ productId, updatedAt: acknowledgedVersion });
    expect(mocks.rpc).toHaveBeenCalledWith('save_mobile_product_transaction_with_version', expect.any(Object));
    expect(parameters.p_expected_updated_at).toBe(previousVersion);
    expect(parameters.p_product.has_variations).toBe(true);
    expect(parameters.p_product.is_draft).toBe(true);
    expect(parameters.p_product.images).toEqual(parentImages);
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('images');
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('image_url');
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('imageUrl');
    expect(parameters.p_variations[0].image_url).toBe(expectedVariationImages.join(','));
    expect(parameters.p_variations[0].image_url).not.toContain(parentImages[0]);
  });

  it('mantém modo família e galeria própria vazia ao salvar a primeira linha de rascunho sem variações', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174020';
    const parentImages = ['https://images.test/parent.webp'];
    mocks.rpc.mockResolvedValueOnce({
      data: [{ product_id: productId, updated_at: '2026-10-25T10:00:01.000Z' }],
      error: null,
    });

    await saveMobileProduct({
      clientProductId: productId,
      operationId: '123e4567-e89b-42d3-a456-426614174021',
      saveUpdatedAt: '2026-10-25T10:00:00.500Z',
      code: 'PROD-PRIMEIRA-VARIACAO',
      name: 'Família em rascunho',
      itemType: 'product',
      isDraft: true,
      status: 'draft',
      hasVariations: true,
      variations: [],
      images: parentImages,
      categoryIds: [],
    }, { returnVersionAcknowledgement: true });

    const parameters = mocks.rpc.mock.calls[0][1];

    expect(parameters.p_product.has_variations).toBe(true);
    expect(parameters.p_product.is_draft).toBe(true);
    expect(parameters.p_product.images).toEqual(parentImages);
    expect(parameters.p_product.technical_specs.variationDetails).toHaveLength(1);
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('images');
    expect(parameters.p_variations).toHaveLength(1);
    expect(parameters.p_variations[0].image_url).toBeNull();
  });

  it('mantém a galeria completa do pai na variação simples, sem reaproveitar URL antiga', async () => {
    const parentImages = Array.from({ length: 18 }, (_, index) =>
      `https://images.test/parent-${index + 1}.webp`
    );

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD-SIMPLES',
      name: 'Produto simples',
      itemType: 'product',
      hasVariations: false,
      variations: [
        {
          id: 'new_PROD-SIMPLES-01',
          name: 'Produto simples',
          sku: 'PROD-SIMPLES-01',
          syncName: false,
          use_parent_name: false,
          images: [],
          imageUrl: 'https://images.test/legacy.webp',
          comboItems: [],
        },
      ],
      images: parentImages,
      categoryIds: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];

    expect(parameters.p_product.images).toEqual(parentImages);
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('images');
    expect(parameters.p_variations[0].use_parent_name).toBe(true);
    expect(parameters.p_variations[0].image_url).toBe(parentImages.join(','));
  });

  it('usa a RPC versionada quando o formulário precisa continuar editando o rascunho', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174050';
    const operationId = '123e4567-e89b-42d3-a456-426614174051';
    const saveUpdatedAt = '2026-10-24T12:30:00.000Z';
    mocks.rpc.mockResolvedValueOnce({
      data: [{ product_id: productId, updated_at: '2026-10-24T12:30:01+00:00' }],
      error: null,
    });

    await expect(
      saveMobileProduct(
        {
          id: productId,
          updated_at: '2026-10-24T12:20:00+00:00',
          operationId,
          saveUpdatedAt,
          name: 'Rascunho editado',
          itemType: 'product',
          isDraft: true,
          variations: [{ id: 'new_TESTE-01', sku: 'TESTE-01', name: 'Rascunho editado' }],
          images: [],
          categoryIds: [],
        },
        { returnVersionAcknowledgement: true }
      )
    ).resolves.toEqual({ productId, updatedAt: '2026-10-24T12:30:01+00:00' });

    expect(mocks.rpc).toHaveBeenCalledWith(
      'save_mobile_product_transaction_with_version',
      expect.objectContaining({
        p_operation_id: operationId,
        p_expected_updated_at: '2026-10-24T12:20:00+00:00',
        p_product: expect.objectContaining({ updated_at: saveUpdatedAt }),
      })
    );
  });

  it('atualiza o snapshot do rascunho versionado com preços próprios/herdados e composição atuais', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174060';
    const ownPriceVariationId = '123e4567-e89b-42d3-a456-426614174061';
    const inheritedPriceVariationId = '123e4567-e89b-42d3-a456-426614174062';
    const component = {
      productId: '123e4567-e89b-42d3-a456-426614174063',
      variationId: '123e4567-e89b-42d3-a456-426614174064',
      quantity: 2,
      description: 'Componente atual',
    };
    const staleSnapshot = {
      id: productId,
      isDraft: true,
      itemType: 'composition',
      unitPrice: '90,00',
      variations: [
        {
          id: ownPriceVariationId,
          price: '90,00',
          syncUnitPrice: true,
          costPrice: '30,00',
          syncCostPrice: false,
          comboItems: [],
        },
      ],
    };
    mocks.rpc.mockResolvedValueOnce({
      data: [{ product_id: productId, updated_at: '2026-10-25T12:30:01.000Z' }],
      error: null,
    });
    getQuery().in.mockImplementation((column: string) =>
      Promise.resolve({
        data: column === 'id'
          ? [
              { id: ownPriceVariationId, cost_price: 31 },
              { id: inheritedPriceVariationId, cost_price: 22 },
            ]
          : [],
        error: null,
      })
    );

    await saveMobileProduct(
      {
        id: productId,
        updated_at: '2026-10-25T12:20:00.000Z',
        operationId: '123e4567-e89b-42d3-a456-426614174065',
        saveUpdatedAt: '2026-10-25T12:30:00.000Z',
        code: 'KIT-RASCUNHO',
        name: 'Kit em rascunho',
        itemType: 'composition',
        isDraft: true,
        status: 'draft',
        hasVariations: true,
        unitPrice: '220,00',
        costPrice: '50,00',
        promoPrice: '180,00',
        comboItems: [component],
        technical_specs: { customField: 'preservado', draftProduct: staleSnapshot },
        variations: [
          {
            id: ownPriceVariationId,
            name: 'Kit Azul',
            sku: 'KIT-RASCUNHO-01',
            price: '165,00',
            promoPrice: '140,00',
            costPrice: '40,00',
            syncUnitPrice: false,
            syncPromoPrice: false,
            syncCostPrice: false,
            comboItems: [component],
          },
          {
            id: inheritedPriceVariationId,
            name: 'Kit Verde',
            sku: 'KIT-RASCUNHO-02',
            price: '220,00',
            promoPrice: '180,00',
            costPrice: '50,00',
            syncUnitPrice: true,
            syncPromoPrice: true,
            syncCostPrice: true,
            comboItems: [component],
          },
        ],
        images: [],
        categoryIds: [],
      },
      { returnVersionAcknowledgement: true }
    );

    const parameters = mocks.rpc.mock.calls[0][1];
    const savedDraft = parameters.p_product.technical_specs.draftProduct;

    expect(parameters.p_product.technical_specs.customField).toBe('preservado');
    expect(savedDraft).toMatchObject({
      id: productId,
      isDraft: true,
      active: false,
      status: 'draft',
      itemType: 'composition',
      unitPrice: '220,00',
      costPrice: '50,00',
      promoPrice: '180,00',
    });
    expect(savedDraft.variations).toMatchObject([
      {
        id: ownPriceVariationId,
        price: '165,00',
        promoPrice: '140,00',
        costPrice: '40,00',
        syncUnitPrice: false,
        syncPromoPrice: false,
        syncCostPrice: false,
        comboItems: [component],
        active: false,
        status: 'hidden',
      },
      {
        id: inheritedPriceVariationId,
        price: '220,00',
        promoPrice: '180,00',
        costPrice: '50,00',
        syncUnitPrice: true,
        syncPromoPrice: true,
        syncCostPrice: true,
        comboItems: [component],
        active: false,
        status: 'hidden',
      },
    ]);
    expect(savedDraft).not.toHaveProperty('technicalSpecs');
    expect(savedDraft).not.toHaveProperty('technical_specs');
    expect(parameters.p_variations).toMatchObject([
      {
        price: 165,
        promo_price: 140,
        cost_price: 31,
        use_parent_price: false,
        use_parent_promo_price: false,
      },
      {
        price: 220,
        promo_price: 180,
        cost_price: 22,
        use_parent_price: true,
        use_parent_promo_price: true,
      },
    ]);
  });

  it('remove o snapshot obsoleto ao finalizar um rascunho após autosave', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174070';
    const variationId = '123e4567-e89b-42d3-a456-426614174071';
    const component = {
      productId: '123e4567-e89b-42d3-a456-426614174073',
      variationId: '123e4567-e89b-42d3-a456-426614174074',
      quantity: 1,
      description: 'Componente final',
    };

    await saveMobileProduct({
      id: productId,
      updated_at: '2026-10-25T12:30:01.000Z',
      operationId: '123e4567-e89b-42d3-a456-426614174072',
      code: 'PROD-FINAL',
      name: 'Produto concluído',
      itemType: 'composition',
      isDraft: false,
      status: 'hidden',
      hasVariations: true,
      unitPrice: '220,00',
      comboItems: [component],
      technical_specs: {
        draftProduct: { id: productId, isDraft: true, variations: [{ id: variationId, price: '90,00' }] },
      },
      variations: [
        {
          id: variationId,
          name: 'Produto Azul',
          sku: 'PROD-FINAL-01',
          price: '165,00',
          syncUnitPrice: false,
          comboItems: [component],
        },
      ],
      images: [],
      categoryIds: [],
    });

    const parameters = mocks.rpc.mock.calls[0][1];
    expect(parameters.p_product.is_draft).toBe(false);
    expect(parameters.p_product.is_combo).toBe(true);
    expect(parameters.p_product.combo_items).toMatchObject([component]);
    expect(parameters.p_product.technical_specs.draftProduct).toBeNull();
    expect(parameters.p_variations[0]).toMatchObject({
      price: 165,
      use_parent_price: false,
      status: 'hidden',
      combo_items: [expect.objectContaining(component)],
    });
  });

}
