import { expect, it, vi } from 'vitest';
import { saveMobileProduct } from '../../products/mobileProductMutationService';
import { fetchRequiredProductCategoryAttributes } from '../../../../../../../shared-utils/productCategoryRequiredAttributes';

export type SaveMobileProductCaseContext = {
  mocks: Record<string, any>;
  getQuery: () => any;
};

export function registerSaveAttributesAndAliasesCases({
  mocks,
  getQuery,
}: SaveMobileProductCaseContext) {
  it('propaga erro da RPC que grava a galeria e mantém o payload de fotos do produto pai', async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: new Error('Falha ao persistir product_images.'),
    });

    await expect(
      saveMobileProduct({
        clientProductId: '123e4567-e89b-42d3-a456-426614174000',
        operationId: '123e4567-e89b-42d3-a456-426614174001',
        code: 'MESA-01',
        name: 'Mesa Aurora',
        itemType: 'product',
        isDraft: true,
        status: 'draft',
        hasVariations: false,
        categoryIds: [],
        images: ['parent-cover.jpg', 'parent-side.jpg'],
        variations: [
          {
            id: '123e4567-e89b-42d3-a456-426614174002',
            sku: 'MESA-01-01',
            name: 'Mesa Aurora',
            status: 'draft',
            active: false,
            images: ['parent-cover.jpg', 'parent-side.jpg'],
          },
        ],
      })
    ).rejects.toThrow('Falha ao persistir product_images.');

    expect(mocks.rpc).toHaveBeenCalledWith(
      'save_mobile_product_transaction',
      expect.objectContaining({
        p_images: ['parent-cover.jpg', 'parent-side.jpg'],
        p_product: expect.objectContaining({
          images: ['parent-cover.jpg', 'parent-side.jpg'],
        }),
      })
    );
  });

  it('salva Modelo/Linha canônico e projeta requisito de categoria com aliases legados', async () => {
    vi.mocked(fetchRequiredProductCategoryAttributes).mockResolvedValue([
      {
        attributeId: 'attribute-model-line',
        name: 'Modelo/Linha',
        requiredCategoryIds: ['category-model'],
      },
    ]);

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'MODEL-LINE',
      name: 'Produto com variações',
      itemType: 'product',
      productKind: 'normal',
      categoryIds: ['category-model'],
      technicalValues: { 'Linha/Modelo': 'Linha Global' },
      variableTechnicalFields: ['Modelo/Linha'],
      hasVariations: true,
      variations: [
        {
          name: 'Produto Azul',
          sku: 'MODEL-LINE-01',
          technicalValues: { 'Linha/Modelo': 'Linha Azul' },
          attributes: [],
          comboItems: [],
        },
        {
          name: 'Produto sem linha',
          sku: 'MODEL-LINE-02',
          technicalValues: { 'Modelo/Linha': '', Modelo: 'Valor legado obsoleto' },
          attributes: [],
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_product.technical_specs.technicalValues).toEqual({
      'Linha/Modelo': 'Linha Global',
      'Modelo/Linha': 'Linha Global',
    });
    expect(parameters.p_variations.map((variation: any) => variation.attributes)).toEqual([
      [{ name: 'Modelo/Linha', value: 'Linha Azul', showName: false }],
      [],
    ]);
    expect(parameters.p_product.technical_specs.variationDetails[1].technicalValues).toEqual({
      'Modelo/Linha': '',
      Modelo: 'Valor legado obsoleto',
    });
  });

  it('preserva opções múltiplas nos atributos da variação e no snapshot técnico', async () => {
    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'MULTI-SELECT',
      name: 'Produto com seleção múltipla',
      itemType: 'product',
      productKind: 'normal',
      hasVariations: true,
      technicalValues: { 'Materiais das corrediças': ['Metal', 'Nylon'] },
      variations: [
        {
          name: 'Produto com seleção múltipla - Metal e Nylon',
          sku: 'MULTI-SELECT-01',
          technicalValues: { 'Materiais das corrediças': ['Metal', 'Nylon'] },
          attributes: [
            {
              name: 'Materiais das corrediças',
              value: ['Metal', 'Nylon'],
              showName: false,
            },
          ],
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_variations[0].attributes).toEqual([
      {
        name: 'Materiais das corrediças',
        value: ['Metal', 'Nylon'],
        showName: false,
      },
    ]);
    expect(parameters.p_product.technical_specs.variationDetails[0].technicalValues).toEqual({
      'Materiais das corrediças': ['Metal', 'Nylon'],
    });
  });

  it('não mascara alias próprio legado de attributes com Modelo/Linha herdado do pai', async () => {
    vi.mocked(fetchRequiredProductCategoryAttributes).mockResolvedValue([
      {
        attributeId: 'attribute-model-line',
        name: 'Modelo/Linha',
        requiredCategoryIds: ['category-model'],
      },
    ]);

    const legacyAttributes = [
      { name: 'Linha/Modelo', value: 'Linha própria', showName: false },
    ];

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'MODEL-LINE-LEGACY',
      name: 'Produto legado com variação',
      itemType: 'product',
      productKind: 'normal',
      categoryIds: ['category-model'],
      technicalValues: { 'Modelo/Linha': 'Linha herdada' },
      hasVariations: true,
      variations: [
        {
          name: 'Produto da linha própria',
          sku: 'MODEL-LINE-LEGACY-01',
          technicalValues: {},
          attributes: legacyAttributes,
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_variations[0].attributes).toEqual(legacyAttributes);
  });

  it('não sobrescreve o atributo canônico mostrado por alias legado conflitante no payload', async () => {
    vi.mocked(fetchRequiredProductCategoryAttributes).mockResolvedValue([
      {
        attributeId: 'attribute-model-line',
        name: 'Modelo/Linha',
        requiredCategoryIds: ['category-model'],
      },
    ]);

    const displayedAttribute = [
      { name: 'Modelo/Linha', value: 'Atributo da variação', showName: true },
    ];

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'MODEL-LINE-CONFLICT',
      name: 'Produto com fontes divergentes',
      itemType: 'product',
      productKind: 'normal',
      categoryIds: ['category-model'],
      technicalValues: { 'Modelo/Linha': 'Modelo do pai' },
      variableTechnicalFields: ['Modelo/Linha'],
      hasVariations: true,
      variations: [
        {
          name: 'Produto com atributo canônico',
          sku: 'MODEL-LINE-CONFLICT-01',
          technicalValues: { 'Linha/Modelo': 'TechnicalValues legado' },
          attributes: displayedAttribute,
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_variations[0].attributes).toEqual(displayedAttribute);
  });

  it('envia um único atributo canônico quando dois requisitos de categoria usam aliases', async () => {
    vi.mocked(fetchRequiredProductCategoryAttributes).mockResolvedValue([
      {
        attributeId: 'legacy-line-model',
        name: 'Linha/Modelo',
        requiredCategoryIds: ['category-model'],
      },
      {
        attributeId: 'canonical-model-line',
        name: 'Modelo/Linha',
        requiredCategoryIds: ['category-model'],
      },
    ]);

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'MODEL-LINE-DUPLICATE-REQUIREMENTS',
      name: 'Produto com requisito técnico duplicado',
      itemType: 'product',
      productKind: 'normal',
      categoryIds: ['category-model'],
      hasVariations: true,
      variations: [
        {
          name: 'Produto com dois aliases técnicos',
          sku: 'MODEL-LINE-DUPLICATE-REQUIREMENTS-01',
          technicalValues: {},
          attributes: [
            { name: 'Linha/Modelo', value: 'Valor legado', showName: false, source: 'legacy' },
            { name: 'Modelo/Linha', value: 'Valor canônico', showName: true, source: 'canonical' },
          ],
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_variations[0].attributes).toEqual([
      { name: 'Modelo/Linha', value: 'Valor canônico', showName: true },
    ]);
  });

  it('não persiste alias antigo quando o override canônico foi explicitamente limpo', async () => {
    vi.mocked(fetchRequiredProductCategoryAttributes).mockResolvedValue([
      {
        attributeId: 'attribute-model-line',
        name: 'Modelo/Linha',
        requiredCategoryIds: ['category-model'],
      },
    ]);

    await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'MODEL-LINE-CLEARED',
      name: 'Produto com campo limpo',
      itemType: 'product',
      productKind: 'normal',
      categoryIds: ['category-model'],
      technicalValues: { 'Modelo/Linha': 'Linha herdada' },
      hasVariations: true,
      variations: [
        {
          name: 'Produto sem linha',
          sku: 'MODEL-LINE-CLEARED-01',
          technicalValues: { 'Modelo/Linha': '' },
          attributes: [{ name: 'Linha/Modelo', value: 'Valor antigo', showName: false }],
          comboItems: [],
        },
      ],
      images: [],
    });

    const [, parameters] = mocks.rpc.mock.calls[0];
    expect(parameters.p_variations[0].attributes).toEqual([]);
  });

  it('envia os campos suportados em uma RPC, converte preço local e deixa o estoque sob controle do inventário', async () => {
    const savedId = await saveMobileProduct({
      clientProductId: '123e4567-e89b-42d3-a456-426614174000',
      operationId: '123e4567-e89b-42d3-a456-426614174001',
      code: 'PROD',
      name: 'Produto de teste',
      itemType: 'product',
      productKind: 'normal',
      category: 'Categoria legada',
      categoryId: 'category-stale',
      categoryIds: ['category-selected-1', 'category-selected-2'],
      brand: 'Morante',
      colors: 'AZUL / VERDE',
      noColors: false,
      unitPrice: '1.234,50',
      promoPrice: '1.199,90',
      costPrice: '1.000,00',
      freightCost: '25,50',
      ipiPercent: '5,25',
      finalPurchasePrice: '1.078,00',
      minStock: '2,5',
      attributes: [{ name: 'Cor', value: 'Azul' }],
      technical_specs: { technicalValues: { Altura: '180' } },
      technicalValues: { Cor: 'Verde', Marca: 'Morante' },
      variations: [
        {
          id: 'new_PROD-01',
          name: 'Produto de teste',
          sku: 'PROD-01',
          attributes: [
            { name: 'Cor', value: 'Azul', showName: false },
            { name: 'Tamanho', value: 'M' },
          ],
          syncUnitPrice: true,
          syncPromoPrice: true,
          discountPercent: '150',
          discountFixed: '150',
          comboItems: [],
          stock: 999,
        },
      ],
      images: [],
    });

    expect(savedId).toBe('saved-product-id');
    expect(mocks.from).toHaveBeenCalledTimes(1);
    expect(mocks.from).toHaveBeenCalledWith('product_variations');
    expect(getQuery().in).toHaveBeenCalledWith('sku', ['PROD-01']);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    const [rpcName, parameters] = mocks.rpc.mock.calls[0];
    expect(rpcName).toBe('save_mobile_product_transaction');
    expect(parameters).toMatchObject({
      p_is_edit: false,
      p_product_id: '123e4567-e89b-42d3-a456-426614174000',
      p_product: {
        unit_price: 1234.5,
        price: 1234.5,
        marketplace_title: 'Produto de teste',
        brand: 'Morante',
        colors: 'AZUL / VERDE',
        no_colors: false,
        promo_price: 1199.9,
        cost_price: 1000,
        freight_cost: 25.5,
        ipi_percent: 5.25,
        final_purchase_price: 1078,
        min_stock: 2.5,
        technical_specs: {
          technicalValues: { Altura: '180', Cor: 'Verde', Marca: 'Morante' },
        },
      },
    });
    expect(parameters.p_product).not.toHaveProperty('weight');
    expect(parameters.p_product).not.toHaveProperty('category');
    expect(parameters.p_product.category_id).toBe('category-selected-1');
    expect(parameters.p_category_ids).toEqual(['category-selected-1', 'category-selected-2']);
    expect(parameters.p_variations[0]).not.toHaveProperty('stock');
    expect(parameters.p_variations[0]).not.toHaveProperty('discountPercent');
    expect(parameters.p_variations[0]).not.toHaveProperty('discountFixed');
    expect(parameters.p_variations[0].combo_items).toEqual([]);
    expect(parameters.p_variations[0].name).toBe('Produto de teste M');
    expect(parameters.p_product.technical_specs.variationDetails).toEqual([
      expect.objectContaining({ id: parameters.p_variations[0].id, stock: 999 }),
    ]);
    expect(parameters.p_variations[0].id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('initialStock');
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('discountPercent');
    expect(parameters.p_product.technical_specs.variationDetails[0]).not.toHaveProperty('discountFixed');
  });

}
