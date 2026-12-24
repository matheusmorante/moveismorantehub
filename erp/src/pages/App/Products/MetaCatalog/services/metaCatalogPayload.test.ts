import { describe, expect, it } from 'vitest';
import {
  buildMetaCatalogDescription,
  buildMetaCatalogItems,
  META_CATALOG_GLOBAL_PREFIX,
  type MetaCatalogProductSource,
  type MetaCatalogVariationSource,
} from './metaCatalogPayload';
import { buildMetaCatalogBatchPayload } from '../../../../../../../shared-utils/metaCatalogBatchPayload';
import { buildProductMetaCatalogSyncItems, type MetaCatalogDeleteItem } from '../../../../../../../shared-utils/productMetaCatalogSyncItems';

describe('buildMetaCatalogItems', () => {
  it('publica somente variações ativas e visíveis e compõe seus dados com o produto pai', () => {
    const product: MetaCatalogProductSource = {
      id: 'product-1',
      name: 'Mesa Morante',
      description: 'Descrição interna',
      whatsapp_description: 'Descrição para WhatsApp',
      status: 'published',
      active: true,
      deleted: false,
      deleted_at: null,
      opportunity_id: 'opportunity-1',
      price: 400,
      images: ['mesa-1.jpg'],
    };
    const variations: MetaCatalogVariationSource[] = [
      {
        id: 'variation-1',
        product_id: product.id,
        status: 'published',
        active: true,
        name: 'Amêndoa',
        sku: 'MESA-AMENDOA',
        price: 250,
        stock: 3,
      },
      {
        id: 'variation-inactive',
        product_id: product.id,
        status: 'draft',
        active: false,
      },
      {
        id: 'variation-hidden',
        product_id: product.id,
        status: 'hidden',
        active: true,
      },
    ];

    const items = buildMetaCatalogItems([product], variations, [
      { id: 'opportunity-1', name: 'Liquidação', observations: 'Semana especial' },
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'variation-1',
      code: 'MESA-AMENDOA',
      name: 'Amêndoa',
      sales_price: 250,
      stock: 3,
      images: ['mesa-1.jpg'],
      brand: 'Móveis Morante',
    });
    expect(items[0].description).toContain('*_⚠️ Aviso Importante (Liquidação): Semana especial_*');
    expect(items[0].description).not.toContain('***');
    expect(items[0].description).toContain('Descrição para WhatsApp');
    expect(items[0].description).not.toContain('Descrição interna');
  });

  it('mantém produtos simples e aplica os fallbacks existentes de preço, código e marca', () => {
    const items = buildMetaCatalogItems(
      [
        {
          id: 'product-simple',
          title: 'Sofá Morante',
          description: 'Descrição do sofá\nDetalhe adicional',
          deleted: false,
          deleted_at: null,
          status: 'published',
          active: true,
          sku: 'SOFA-01',
        },
      ],
      [],
      []
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'product-simple',
      code: 'SOFA-01',
      name: 'Sofá Morante',
      sales_price: 0,
      images: [],
      brand: 'Móveis Morante',
    });
    expect(items[0].description).toContain('Descrição do sofá');
    expect(items[0].description).toContain('Detalhe adicional');
  });

  it('ignora produtos com is_draft: true', () => {
    const items = buildMetaCatalogItems(
      [
        {
          id: 'product-draft',
          name: 'Produto Rascunho',
          status: 'published',
          active: true,
          deleted: false,
          deleted_at: null,
          is_draft: true,
        },
      ],
      [],
      []
    );

    expect(items).toHaveLength(0);
  });

  it('resolve a categoria real (Ambiente > Categoria) e atribui condition, material, slug e url aos itens', () => {
    const product: MetaCatalogProductSource = {
      id: 'prod-cat-1',
      name: 'Armário Aéreo 3 Portas',
      slug: 'armario-aereo-3-portas',
      status: 'published',
      active: true,
      deleted: false,
      deleted_at: null,
      price: 599.9,
      is_salvado: true,
      material: 'MDF',
      product_categories: [
        { categories: { name: 'Cozinha', type: 'environment' } },
        { categories: { name: 'Armários Aéreos', type: 'category' } },
      ],
      images: ['https://example.com/armario.jpg'],
    };

    const variations: MetaCatalogVariationSource[] = [
      {
        id: 'var-1',
        product_id: 'prod-cat-1',
        sku: 'ARM-01-BR',
        name: 'Armário Aéreo - Branco',
        status: 'published',
        active: true,
        attributes: [{ name: 'Cor', value: 'Branco' }, { name: 'Tamanho', value: '120cm' }],
      },
    ];

    const items = buildMetaCatalogItems([product], variations, []);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'var-1',
      code: 'ARM-01-BR',
      name: 'Armário Aéreo - Branco',
      productType: 'Cozinha > Armários Aéreos',
      condition: 'refurbished',
      is_salvado: true,
      material: 'MDF',
      color: 'Branco',
      size: '120cm',
      slug: 'armario-aereo-3-portas',
      url: 'https://moveismorante.com.br/produto/armario-aereo-3-portas?var=var-1',
    });
  });

  it('aplica fallback "Móveis" e nunca "Furniture" quando produto não tem categoria', () => {
    const items = buildMetaCatalogItems(
      [
        {
          id: 'prod-sem-cat',
          name: 'Produto Sem Categoria',
          slug: 'prod-sem-cat',
          status: 'published',
          active: true,
          deleted: false,
          deleted_at: null,
          price: 100,
        },
      ],
      [],
      []
    );

    expect(items).toHaveLength(1);
    expect(items[0].productType).toBe('Móveis');
    expect(items[0].productType).not.toBe('Furniture');
    expect(items[0].condition).toBe('new');
    expect(items[0].url).toBe('https://moveismorante.com.br/produto/prod-sem-cat');
  });

  it('permite que produtos salvados e suas variações com active=false sejam incluídos se status=published', () => {
    const product: MetaCatalogProductSource = {
      id: 'paris-salvado-1',
      code: '000314',
      name: 'Guarda-Roupa Paris Queima dos Salvados',
      slug: 'guarda-roupa-paris-queima-dos-salvados',
      status: 'published',
      active: false, // salvados são active=false no ERP
      is_salvado: true,
      product_kind: 'salvado',
      deleted: false,
      deleted_at: null,
      price: 1399,
      images: ['paris.jpg'],
    };

    const variations: MetaCatalogVariationSource[] = [
      {
        id: 'var-preto',
        product_id: 'paris-salvado-1',
        sku: '000314-01',
        name: 'Guarda-Roupa Paris Preto',
        status: 'published',
        active: false, // salvado
        attributes: [{ name: 'Cor', value: 'Preto' }],
      },
      {
        id: 'var-branco',
        product_id: 'paris-salvado-1',
        sku: '000314-04',
        name: 'Guarda-Roupa Paris Branco',
        status: 'hidden',
        active: false,
      },
    ];

    const items = buildMetaCatalogItems([product], variations, []);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'var-preto',
      code: '000314-01',
      name: 'Guarda-Roupa Paris Preto',
      condition: 'refurbished',
      is_salvado: true,
      color: 'Preto',
      url: 'https://moveismorante.com.br/produto/guarda-roupa-paris-queima-dos-salvados?var=var-preto',
    });
  });

  it('rejeita identificador em formato slug e resolve estritamente para o SKU oficial derivado do parent.code', () => {
    const product: MetaCatalogProductSource = {
      id: 'prod-slug-test',
      code: '000213',
      name: 'Armário Aéreo Florença 3 Portas 1,20 100% MDF',
      slug: 'armario-aereo-florenca-3-portas-120-100-mdf',
      status: 'published',
      active: true,
      deleted: false,
      deleted_at: null,
      price: 349,
      images: ['armario.jpg'],
    };

    const variations: MetaCatalogVariationSource[] = [
      {
        id: 'var-uuid-canary',
        product_id: 'prod-slug-test',
        sku: 'armario-aereo-florenca-3-portas-120-100-mdf-canary', // <-- slug legado
        name: 'Armário Aéreo Florença 3 Portas 1,20 100% MDF Canary',
        status: 'published',
        active: true,
      },
    ];

    const items = buildMetaCatalogItems([product], variations, []);

    expect(items).toHaveLength(1);
    expect(items[0].code).toBe('000213-01');
    expect(items[0].code).not.toContain('armario-aereo');
  });

  it('exclui produtos desativados (active: false) mesmo com status published quando não forem salvados', () => {
    const product: MetaCatalogProductSource = {
      id: 'prod-inativo',
      code: '000368',
      name: 'Balcão para Pia Jk 1º Linha 3 Gavetas',
      status: 'published',
      active: false,
      is_salvado: false,
      deleted: false,
      deleted_at: null,
      price: 449,
      images: ['balcao.jpg'],
    };

    const variations: MetaCatalogVariationSource[] = [
      {
        id: 'var-1',
        product_id: 'prod-inativo',
        sku: '000368-01',
        name: 'Balcão para Pia Jk 1º Linha 3 Gavetas',
        status: 'published',
        active: false,
      },
    ];

    const items = buildMetaCatalogItems([product], variations, []);
    expect(items).toHaveLength(0);
  });
  it('gera códigos de exclusão legados com sufixo UUID e código do pai para variações ocultas (ex: Sofá Ibiza)', () => {
    const parent: MetaCatalogProductSource = {
      id: 'b85d5c3f-4b19-40fe-bb53-d2dd7ec428f7',
      code: '000132',
      name: 'Sofá Ibiza 2,90m 3 Lugares Retrátil e Reclinavel',
      status: 'hidden',
      active: false,
      is_salvado: true,
      deleted: false,
    };
    const variations: MetaCatalogVariationSource[] = [
      {
        id: '641cc66d-328b-4627-85a2-a4dcb45a0d53',
        product_id: parent.id,
        sku: '000227-01',
        name: 'Sofá Ibiza 2,90m 3 Lugares Retrátil e Reclinavel',
        status: 'hidden',
        active: false,
      },
    ];

    const syncItems = buildProductMetaCatalogSyncItems(parent, variations, []);
    const deleteCodes = syncItems
      .filter((item): item is MetaCatalogDeleteItem => 'deleted' in item)
      .map((item) => item.code);

    expect(deleteCodes).toContain('000227-01');
    expect(deleteCodes).toContain('000227-01-641cc6');
    expect(deleteCodes).toContain('000132-01');
    expect(deleteCodes).toContain('000132-641cc6');
    expect(deleteCodes).toContain('641cc66d-328b-4627-85a2-a4dcb45a0d53');
  });

  it('envia descrição base única seguida do aviso em negrito e itálico para Salvados, Última Unidade e Mega Liquidação', () => {
    const customBase = '🚚📦 Entrega rápida\n\nMóveis Morante\n\n👁‍🗨 ESPECIFICAÇÕES:';
    const cases = [
      {
        id: 'opp-salvado',
        name: 'Queima dos Salvados',
        slug: 'salvado',
        observations: 'Móveis Salvados\n\nPode apresentar avarias.\n\nPeça única.',
        expectedNotice: [
          '*_⚠️ Aviso Importante (Queima dos Salvados):_*',
          '*_Móveis Salvados_*',
          '*_Pode apresentar avarias._*',
          '*_Peça única._*',
        ].join('\n\n'),
      },
      {
        id: 'opp-ultima',
        name: 'Última Unidade',
        slug: 'mostruario',
        observations: 'Móvel em última unidade do mostruário.\n\nAproveite!',
        expectedNotice: [
          '*_⚠️ Aviso Importante (Última Unidade):_*',
          '*_Móvel em última unidade do mostruário._*',
          '*_Aproveite!_*',
        ].join('\n\n'),
      },
      {
        id: 'opp-mega',
        name: 'Mega Liquidação',
        slug: 'liquidacao',
        observations: 'Mega Liquidação\n\nPreço promocional por tempo limitado.',
        expectedNotice: [
          '*_⚠️ Aviso Importante (Mega Liquidação):_*',
          '*_Preço promocional por tempo limitado._*',
        ].join('\n\n'),
      },
    ];

    for (const opportunity of cases) {
      const items = buildMetaCatalogItems(
        [
          {
            id: `prod-${opportunity.slug}`,
            code: `SKU-${opportunity.slug}`,
            name: 'Produto Teste',
            description: 'Descrição real do móvel.',
            status: 'published',
            active: opportunity.slug !== 'salvado',
            is_salvado: opportunity.slug === 'salvado',
            deleted: false,
            deleted_at: null,
            opportunity_id: opportunity.id,
            price: 999,
            images: ['https://cdn.example.test/foto.jpg'],
          },
        ],
        [],
        [opportunity]
      );

      const batch = buildMetaCatalogBatchPayload(items, customBase);
      const description = batch.requests[0].data.description as string;

      expect(description).toBe(
        [customBase, opportunity.expectedNotice, 'Descrição real do móvel.'].join('\n\n')
      );
      expect(description.split(customBase)).toHaveLength(2);
      expect(description).not.toContain(META_CATALOG_GLOBAL_PREFIX.trim());
    }
  });

  it('remove prefixos duplicados caso a descrição já venha com a base antiga e a configurada', () => {
    const customBase = 'Base configurada da loja';
    const duplicated = `${META_CATALOG_GLOBAL_PREFIX.trim()}\n\n${customBase}\n\n${customBase}\n\nConteúdo do móvel`;
    expect(buildMetaCatalogDescription(duplicated, customBase)).toBe(
      `${customBase}\n\nConteúdo do móvel`
    );
  });
});
