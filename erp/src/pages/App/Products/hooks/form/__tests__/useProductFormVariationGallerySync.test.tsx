// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProductFormModal } from '../drafts/useProductFormModal';
import type { Product, Variation } from '@/pages/types/product.type';

const mocks = vi.hoisted(() => ({
  saveVariation: vi.fn(),
  getFullProduct: vi.fn(),
  getNextSequentialProductCode: vi.fn(),
  physicalDeleteVariation: vi.fn(),
  autoSaveDraft: vi.fn(),
  submit: vi.fn(),
  editing: vi.fn(),
}));

vi.mock('@/pages/utils/productService/productService', () => ({
  saveVariation: mocks.saveVariation,
  getFullProduct: mocks.getFullProduct,
  getNextSequentialProductCode: mocks.getNextSequentialProductCode,
  physicalDeleteVariation: mocks.physicalDeleteVariation,
}));
vi.mock('@/pages/utils/categoryService', () => ({
  fetchGroupsAndCategories: async () => ({ categories: [] }),
}));
vi.mock('@/pages/utils/personService', () => ({
  subscribeToPeople: () => () => {},
}));
vi.mock('../ai/useProductFormAi', () => ({ useProductFormAi: () => ({}) }));
vi.mock('../../fiscal/useProductJevClassification', () => ({
  useProductJevClassification: () => ({}),
}));
vi.mock('../fields/useProductFormPricing', () => ({
  useProductFormPricing: () => ({
    initializeDiscounts: vi.fn(),
    setDiscountFixed: vi.fn(),
    setDiscountPercent: vi.fn(),
  }),
}));
vi.mock('../fields/useProductFormImages', () => ({
  useProductFormImages: () => ({}),
}));
vi.mock('../fields/useProductFormSync', () => ({
  useProductFormSync: () => {},
}));
vi.mock('../submission/useProductFormSubmit', () => ({
  useProductFormSubmit: () => ({ handleSubmit: mocks.submit }),
}));
vi.mock('../drafts/useProductFormDraft', () => ({
  useProductFormDraft: () => ({
    autoSaveDraft: mocks.autoSaveDraft,
    autoSaveStatus: 'idle',
  }),
}));
vi.mock('../variations/useProductFormVariations', async () => {
  const { useRef } = await import('react');
  return {
    useProductFormVariations: () => ({
      pendingNewVariationIdRef: useRef<string | null>(null),
      setEditingVariationId: mocks.editing,
      setEditingVariationIssue: vi.fn(),
      editingVariationId: null,
    }),
  };
});
vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const parentId = '00000000-0000-4000-8000-000000000301';
const var1Id = '00000000-0000-4000-8000-000000000302';
const var2Id = '00000000-0000-4000-8000-000000000303';

const makeVariation = (id: string, sku: string, color: string, images: string[] = []): Variation => ({
  id,
  name: `Cadeira Estofada ${color}`,
  sku,
  stock: 2,
  unitPrice: 250,
  active: true,
  status: 'hidden',
  attributes: [{ name: 'Cor', value: color }],
  width: 80,
  height: 90,
  depth: 60,
  images,
});

const makeSavedProduct = (images: string[] = []): Product => ({
  id: parentId,
  code: '301',
  name: 'Cadeira Estofada',
  unitPrice: 250,
  description: '',
  unit: 'UN',
  itemType: 'product',
  productKind: 'normal',
  categoryIds: ['cat-cadeiras'],
  mainSupplierId: 'sup-1',
  active: true,
  status: 'hidden',
  isDraft: false,
  hasVariations: true,
  images,
  variations: [
    makeVariation(var1Id, '301-01', 'Areia', images),
    makeVariation(var2Id, '301-02', 'Grafite', []),
  ],
  technicalValues: {
    Cor: 'Areia',
    Marca: 'Morante',
    Modelo: 'Padrão',
    'Material da estrutura': 'Madeira',
  },
});

describe('sincronização da galeria pai ao salvar variação no formulário de produto', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveVariation.mockResolvedValue(undefined);
    mocks.autoSaveDraft.mockResolvedValue(true);
    mocks.submit.mockResolvedValue(true);
  });

  afterEach(cleanup);

  it('envia parentImages ao salvar variação quando fotos novas foram colocadas na galeria de produto salvo e evita reenvio sem alteração posterior', async () => {
    const initialPhoto = 'https://cdn.test/inicial.webp';
    const addedPhoto = 'https://cdn.test/nova-galeria.webp';
    const loaded = makeSavedProduct([initialPhoto]);
    mocks.getFullProduct.mockResolvedValueOnce(loaded);

    const { result } = renderHook(() =>
      useProductFormModal({
        isOpen: true,
        onClose: vi.fn(),
        product: loaded,
        initialData: loaded,
      })
    );

    await waitFor(() => {
      expect(result.current.formData.images).toEqual([initialPhoto]);
    });

    // Salvar variação sem ter alterado a galeria mantém chamada enxuta de 2 argumentos
    await act(async () => {
      expect(
        await result.current.handleSaveVariation({
          ...result.current.formData.variations![0],
          unitPrice: 270,
        })
      ).toBe(true);
    });
    expect(mocks.saveVariation).toHaveBeenLastCalledWith(
      parentId,
      expect.objectContaining({ id: var1Id, unitPrice: 270 })
    );
    expect(mocks.saveVariation.mock.calls[0]).toHaveLength(2);

    // Simula adição de foto na galeria + vínculo na 2ª variação + clique em "Salvar Variação"
    const updatedGallery = [initialPhoto, addedPhoto];
    act(() => {
      result.current.setFormData((prev) => ({
        ...prev,
        images: updatedGallery,
      }));
    });

    await act(async () => {
      expect(
        await result.current.handleSaveVariation({
          ...result.current.formData.variations![1],
          images: [addedPhoto],
        })
      ).toBe(true);
    });

    expect(mocks.saveVariation).toHaveBeenLastCalledWith(
      parentId,
      expect.objectContaining({ id: var2Id, images: [addedPhoto] }),
      { parentImages: updatedGallery }
    );
    expect(result.current.formData.images).toEqual(updatedGallery);
    expect(result.current.formData.variations?.[1].images).toEqual([addedPhoto]);

    // Nova gravação de variação sem nova mudança na galeria não repete replace_product_images
    await act(async () => {
      expect(
        await result.current.handleSaveVariation({
          ...result.current.formData.variations![1],
          unitPrice: 280,
          images: [addedPhoto],
        })
      ).toBe(true);
    });
    expect(mocks.saveVariation.mock.calls[2]).toHaveLength(2);
  });

  it('sincroniza parentImages após recorte global em produto cadastrado e retenta envio se a primeira gravação falhar', async () => {
    const originalPhoto = 'https://cdn.test/original.webp';
    const croppedPhoto = 'https://cdn.test/recortada.webp';
    const loaded = makeSavedProduct([originalPhoto]);
    mocks.getFullProduct.mockResolvedValueOnce(loaded);

    const { result } = renderHook(() =>
      useProductFormModal({
        isOpen: true,
        onClose: vi.fn(),
        product: loaded,
        initialData: loaded,
      })
    );

    await waitFor(() => {
      expect(result.current.formData.images).toEqual([originalPhoto]);
    });

    await act(async () => {
      expect(await result.current.handleReplaceImageGlobal(originalPhoto, croppedPhoto)).toBe(true);
    });
    expect(result.current.formData.images).toEqual([croppedPhoto]);

    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.saveVariation.mockRejectedValueOnce(new Error('Falha temporária'));

    await act(async () => {
      expect(
        await result.current.handleSaveVariation(result.current.formData.variations![0])
      ).toBe(false);
    });

    // Como a primeira gravação falhou, a segunda tentativa ainda envia parentImages
    mocks.saveVariation.mockResolvedValueOnce(undefined);
    await act(async () => {
      expect(
        await result.current.handleSaveVariation(result.current.formData.variations![0])
      ).toBe(true);
    });

    expect(mocks.saveVariation).toHaveBeenLastCalledWith(
      parentId,
      expect.objectContaining({ id: var1Id, images: [croppedPhoto] }),
      { parentImages: [croppedPhoto] }
    );
  });
});
