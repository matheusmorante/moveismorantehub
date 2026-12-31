import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Product from '@/pages/types/product.type';
import { mapFromDB } from './mapping/productMapper';
import { updateProduct } from './mutations/productMutationService';
import { saveVariation } from './mutations/productVariationActionsService';

const dbState = vi.hoisted(() => ({
  localProducts: [] as Product[],
  saveLocalProducts: vi.fn((next: Product[]) => {
    dbState.localProducts = structuredClone(next);
  }),
  notifySubscribers: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  upsertCalls: [] as Array<{ table: string; value: any }>,
  updateCalls: [] as Array<{ table: string; value: any; filter?: { col: string; val: any } }>,
  rpcCalls: [] as Array<{ fn: string; args: any }>,
  rpcErrorOnReplaceImages: null as Error | null,
  getFullProduct: vi.fn(),
  resolveVariationSkuForPersistence: vi.fn(),
  isVariationSkuUniqueConstraintError: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {
    from: dbState.from,
    rpc: dbState.rpc,
  },
}));
vi.mock('@/lib/queryClient', () => ({
  queryClient: { invalidateQueries: dbState.invalidateQueries },
}));
vi.mock('./drafts/productLocalCache', () => ({
  LOCAL_STORAGE_KEY: 'local_products',
  getLocalProducts: () => dbState.localProducts,
  saveLocalProducts: dbState.saveLocalProducts,
  notifySubscribers: dbState.notifySubscribers,
}));
vi.mock('./catalog/productMetaCatalogSync', () => ({
  triggerProductMetaCatalogSync: vi.fn(),
}));
vi.mock('./queries/productQueryService', () => ({
  getFullProduct: dbState.getFullProduct,
}));
vi.mock('./queries/productVariationSkuAvailabilityService', () => ({
  resolveVariationSkuForPersistence: dbState.resolveVariationSkuForPersistence,
  isVariationSkuUniqueConstraintError: dbState.isVariationSkuUniqueConstraintError,
}));

const parentId = '00000000-0000-4000-8000-000000000101';
const var1Id = '00000000-0000-4000-8000-000000000201';
const var2Id = '00000000-0000-4000-8000-000000000202';

const makeLocalParent = (overrides: Partial<Product>): Product => ({
  id: parentId,
  code: '101',
  name: 'Produto Teste',
  description: '',
  unit: 'UN',
  itemType: 'product',
  unitPrice: 1000,
  images: [],
  hasVariations: false,
  isDraft: false,
  active: true,
  status: 'hidden',
  variations: [],
  ...overrides,
});

describe('persistência sincronizada de galeria do produto e variação', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbState.localProducts = [];
    dbState.upsertCalls = [];
    dbState.updateCalls = [];
    dbState.rpcCalls = [];
    dbState.rpcErrorOnReplaceImages = null;
    dbState.getFullProduct.mockResolvedValue(null);
    dbState.resolveVariationSkuForPersistence.mockImplementation(
      async (input: { parentCode: string; requestedSku?: string | null }) => ({
        sku: input.requestedSku || `${input.parentCode}-01`,
        generated: !input.requestedSku,
      })
    );
    dbState.isVariationSkuUniqueConstraintError.mockReturnValue(false);

    dbState.rpc.mockImplementation(async (fn: string, args: any) => {
      dbState.rpcCalls.push({ fn, args });
      if (fn === 'replace_product_images' && dbState.rpcErrorOnReplaceImages) {
        return { data: null, error: dbState.rpcErrorOnReplaceImages };
      }
      return { data: null, error: null };
    });

    dbState.from.mockImplementation((table: string) => {
      const entryState: { filter?: { col: string; val: any } } = {};
      const chain: any = {
        select: vi.fn(() => chain),
        insert: vi.fn(() => chain),
        upsert: vi.fn(async (val: any) => {
          dbState.upsertCalls.push({ table, value: val });
          return { error: null };
        }),
        update: vi.fn((val: any) => {
          const entry = { table, value: val, filter: entryState.filter };
          dbState.updateCalls.push(entry);
          return chain;
        }),
        eq: vi.fn((col: string, val: any) => {
          const last = dbState.updateCalls[dbState.updateCalls.length - 1];
          if (last) last.filter = { col, val };
          return chain;
        }),
        in: vi.fn(() => chain),
        neq: vi.fn(() => chain),
        is: vi.fn(() => chain),
        limit: vi.fn(() => chain),
        single: vi.fn(async () => ({
          data: {
            id: parentId,
            name: 'Sofá Modular',
            code: '101',
            item_type: 'product',
            is_draft: false,
            status: 'hidden',
            active: true,
          },
          error: null,
        })),
        maybeSingle: vi.fn(async () => ({ data: null, error: null })),
        then: (resolve: (val: any) => unknown) =>
          Promise.resolve({ data: [], error: null }).then(resolve),
      };
      return chain;
    });
  });

  it('persiste galeria do produto em product_images e products.images ao salvar variação de produto existente e mantém ao reabrir', async () => {
    dbState.localProducts = [
      makeLocalParent({
        name: 'Sofá Modular',
        unitPrice: 1800,
        hasVariations: true,
        variations: [
          {
            id: var1Id,
            sku: '101-01',
            name: 'Sofá Modular Bege',
            unitPrice: 1800,
            stock: 2,
            active: true,
            status: 'hidden',
            attributes: [{ name: 'Cor', value: 'Bege' }],
            images: [],
          },
        ],
      }),
    ];

    const galleryPhotos = [
      'https://cdn.test/sofa-frente.webp',
      'https://cdn.test/sofa-detalhe.webp',
    ];

    await saveVariation(
      parentId,
      {
        id: var2Id,
        sku: '101-02',
        name: 'Sofá Modular Cinza',
        unitPrice: 1950,
        stock: 3,
        active: true,
        status: 'hidden',
        attributes: [{ name: 'Cor', value: 'Cinza' }],
        images: galleryPhotos,
      },
      { parentImages: galleryPhotos }
    );

    const varUpsert = dbState.upsertCalls.find((call) => call.table === 'product_variations');
    expect(varUpsert?.value).toMatchObject({
      id: var2Id,
      product_id: parentId,
      image_url: galleryPhotos.join(','),
    });

    expect(dbState.rpcCalls).toContainEqual({
      fn: 'replace_product_images',
      args: { p_product_id: parentId, p_image_urls: galleryPhotos },
    });

    const parentUpdate = dbState.updateCalls.find((call) => call.table === 'products');
    expect(parentUpdate?.value).toMatchObject({
      images: galleryPhotos,
      has_variations: true,
    });

    expect(dbState.localProducts[0].images).toEqual(galleryPhotos);
    expect(dbState.localProducts[0].hasVariations).toBe(true);

    const reopened = mapFromDB({
      id: parentId,
      code: '101',
      name: 'Sofá Modular',
      item_type: 'product',
      is_draft: false,
      active: true,
      status: 'hidden',
      has_variations: true,
      images: parentUpdate?.value.images,
      product_images: galleryPhotos.map((image_url, index) => ({
        image_url,
        is_main: index === 0,
      })),
      product_variations: [
        {
          id: var1Id,
          product_id: parentId,
          sku: '101-01',
          name: 'Sofá Modular Bege',
          price: 1800,
          stock: 2,
          active: true,
          status: 'hidden',
          image_url: null,
        },
        {
          id: var2Id,
          product_id: parentId,
          sku: '101-02',
          name: 'Sofá Modular Cinza',
          price: 1950,
          stock: 3,
          active: true,
          status: 'hidden',
          image_url: varUpsert?.value.image_url,
        },
      ],
    });

    expect(reopened.images).toEqual(galleryPhotos);
    expect(reopened.variations?.[1].images).toEqual(galleryPhotos);
  });

  it('reaproveita sort_order e faz fallback para products.images quando product_images vem fora de ordem', () => {
    const ordered = [
      'https://cdn.example.com/foto-1.jpg',
      'https://cdn.example.com/foto-2.jpg',
      'https://cdn.example.com/foto-3.jpg',
      'https://cdn.example.com/foto-4.jpg',
    ];

    const bySortOrder = mapFromDB({
      id: parentId,
      code: '101',
      name: 'Produto Simples',
      item_type: 'product',
      is_draft: false,
      active: true,
      status: 'published',
      has_variations: false,
      images: ordered,
      product_images: [
        { image_url: ordered[3], is_main: false, sort_order: 3 },
        { image_url: ordered[1], is_main: false, sort_order: 1 },
        { image_url: ordered[0], is_main: true, sort_order: 0 },
        { image_url: ordered[2], is_main: false, sort_order: 2 },
      ],
      product_variations: [],
    });
    expect(bySortOrder.images).toEqual(ordered);

    const byFallback = mapFromDB({
      id: parentId,
      code: '101',
      name: 'Produto Simples Legado',
      item_type: 'product',
      is_draft: false,
      active: true,
      status: 'published',
      has_variations: false,
      images: ordered,
      product_images: [
        { image_url: ordered[2], is_main: false },
        { image_url: ordered[0], is_main: true },
        { image_url: ordered[3], is_main: false },
        { image_url: ordered[1], is_main: false },
      ],
      product_variations: [],
    });
    expect(byFallback.images).toEqual(ordered);
  });

  it('em produto com variação única, não sobrescreve as fotos com o cache antigo quando recebe parentImages', async () => {
    dbState.localProducts = [
      makeLocalParent({
        name: 'Poltrona',
        unitPrice: 900,
        variations: [
          {
            id: var1Id,
            sku: '101-01',
            name: 'Poltrona',
            unitPrice: 900,
            stock: 5,
            active: true,
            status: 'hidden',
            attributes: [],
            images: [],
          },
        ],
      }),
    ];

    const updatedPhotos = ['https://cdn.test/poltrona-1.webp'];
    await saveVariation(
      parentId,
      {
        id: var1Id,
        sku: '101-01',
        name: 'Poltrona',
        unitPrice: 900,
        stock: 5,
        active: true,
        status: 'hidden',
        attributes: [],
        images: updatedPhotos,
      },
      { parentImages: updatedPhotos }
    );

    const varUpsert = dbState.upsertCalls.find((call) => call.table === 'product_variations');
    expect(varUpsert?.value.image_url).toBe('https://cdn.test/poltrona-1.webp');
    expect(dbState.localProducts[0].images).toEqual(updatedPhotos);
    expect(dbState.localProducts[0].variations?.[0].images).toEqual(updatedPhotos);
  });

  it('carrega produto pai remoto quando saveVariation encontra cache local vazio', async () => {
    dbState.getFullProduct.mockResolvedValueOnce(
      makeLocalParent({
        name: 'Mesa de Jantar',
        unitPrice: 1200,
        hasVariations: true,
      })
    );

    const photos = ['https://cdn.test/mesa-carvalho.webp'];
    await saveVariation(
      parentId,
      {
        id: var1Id,
        sku: '101-01',
        name: 'Mesa Carvalho',
        unitPrice: 1200,
        stock: 1,
        active: true,
        status: 'hidden',
        attributes: [{ name: 'Acabamento', value: 'Carvalho' }],
        images: photos,
      },
      { parentImages: photos }
    );

    expect(dbState.getFullProduct).toHaveBeenCalledWith(parentId);
    expect(dbState.rpcCalls).toContainEqual({
      fn: 'replace_product_images',
      args: { p_product_id: parentId, p_image_urls: photos },
    });
    expect(dbState.upsertCalls[0]?.value.image_url).toBe(photos[0]);
  });

  it('propaga falha de replace_product_images e não atualiza o cache local antes da confirmação', async () => {
    dbState.localProducts = [
      makeLocalParent({
        name: 'Sofá',
        unitPrice: 1000,
      }),
    ];
    dbState.rpcErrorOnReplaceImages = new Error('Falha ao atualizar galeria');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      saveVariation(
        parentId,
        {
          id: var1Id,
          sku: '101-01',
          name: 'Sofá Cinza',
          unitPrice: 1000,
          stock: 1,
          active: true,
          status: 'hidden',
          attributes: [],
          images: ['https://cdn.test/sofa.webp'],
        },
        { parentImages: ['https://cdn.test/sofa.webp'] }
      )
    ).rejects.toThrow('Falha ao atualizar galeria');

    expect(dbState.saveLocalProducts).not.toHaveBeenCalled();
  });

  it('updateProduct sem cache local sincroniza product_images, image_url das variações e cache', async () => {
    const gallery = [
      'https://cdn.test/galeria-1.webp',
      'https://cdn.test/galeria-2.webp',
    ];

    await updateProduct(parentId, {
      images: gallery,
      variations: [
        {
          id: var1Id,
          sku: '101-01',
          name: 'Cor A',
          stock: 4,
          unitPrice: 500,
          active: true,
          attributes: [],
          images: ['https://cdn.test/galeria-1.webp'],
        },
      ],
    });

    expect(dbState.rpcCalls).toContainEqual({
      fn: 'replace_product_images',
      args: { p_product_id: parentId, p_image_urls: gallery },
    });

    const varUpdate = dbState.updateCalls.find((call) => call.table === 'product_variations');
    expect(varUpdate?.value).toEqual({
      stock: 4,
      image_url: 'https://cdn.test/galeria-1.webp',
    });
    expect(varUpdate?.filter).toEqual({ col: 'id', val: var1Id });

    expect(dbState.localProducts[0].images).toEqual(gallery);
    expect(dbState.localProducts[0].variations?.[0].images).toEqual([
      'https://cdn.test/galeria-1.webp',
    ]);
  });
});
