// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useZodForm } from '@/hooks/useZodForm';
import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';
import { ensureProductMetaCatalogSync } from '@/pages/utils/productService/catalog/productMetaCatalogSync';
import { validateProductImageLimits } from '@/pages/utils/productService/mapping/productImageHelpers';
import { toast } from 'react-toastify';
import { createProductVariationFormSchema } from '../../../../../../../../shared-utils/productVariationValidation';
import { useProductFormDraft } from '../drafts/useProductFormDraft';
import { useProductFormSubmit } from '../submission/useProductFormSubmit';
import { useProductFormVariationSave } from '../variations/useProductFormVariationSave';

const mocks = vi.hoisted(() => ({ saveProduct: vi.fn(), saveVariation: vi.fn() }));
vi.mock('@/pages/utils/productService/productService', () => mocks);
vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), warn: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/pages/utils/productService/catalog/productMetaCatalogSync', () => ({
  ensureProductMetaCatalogSync: vi.fn().mockResolvedValue({ success: true, count: 0 }),
}));

beforeEach(() => {
  vi.mocked(ensureProductMetaCatalogSync).mockResolvedValue({ success: true, count: 0 });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const firstVariation: Variation = {
  id: 'first', name: 'Armário branco', sku: 'SKU-1', stock: 0, unitPrice: 150,
  active: false, status: 'hidden', attributes: [], width: 80, height: 180, depth: 50,
};
const newVariation: Variation = {
  ...firstVariation, id: 'second', name: 'Armário cinza', sku: 'SKU-2',
};

function renderDraft(initial: Partial<Product>) {
  return renderHook(() => {
    const [formData, setFormData] = useState<Partial<Product>>(initial);
    const latestFormDataRef = useRef(formData);
    latestFormDataRef.current = formData;
    const hasChanged = useRef(true);
    const initialFormDataRef = useRef('');
    const draft = useProductFormDraft(formData, setFormData, true, !initial.id, null,
      hasChanged, initialFormDataRef);
    const { validateAndRun } = useZodForm(createProductVariationFormSchema(formData, false), {
      id: '', sku: '', name: '', stock: 0, unitPrice: 0, active: true, attributes: [],
    });
    const saveVariation = useProductFormVariationSave({
      validateSavedVariation: validateAndRun,
      latestFormDataRef,
      autoSaveDraft: draft.autoSaveDraft,
      isDraftProduct: true,
      pendingNewVariationIdRef: useRef<string | null>('second'),
      setFormData,
      setEditingVariationId: vi.fn(),
      draftSaveTimerRef: useRef<ReturnType<typeof setTimeout> | null>(null),
    });
    const submit = useProductFormSubmit({
      formData, setFormData, product: initial.id ? initial as Product : null,
      isRegisteredProduct: false, setValidationErrors: vi.fn(), setActiveTab: vi.fn(),
      variations: { setEditingVariationId: vi.fn() }, draft, setLoading: vi.fn(),
      setSaveResult: vi.fn(), hasChanged, initialFormDataRef, onClose: vi.fn(),
    });
    return { formData, setFormData, draft, saveVariation, submit };
  });
}

describe('salvamento de variação no rascunho', () => {
  it('salva uma nova variação quando a anterior herdava toda a galeria de 28 fotos', async () => {
    const id = '9b2ec3b1-8629-4514-b38b-3894fb33719f';
    const images = Array.from({ length: 28 }, (_, index) => `https://images.test/${index}.webp`);
    let persisted: Product | undefined;
    mocks.saveProduct.mockImplementation(async (product: Product) => {
      validateProductImageLimits(product);
      persisted = structuredClone(product);
      product.updatedAt = '2026-12-02T17:00:00.000Z';
      return id;
    });
    const { result } = renderDraft({
      id, updatedAt: '2026-12-02T16:00:00.000Z', name: 'Armário', unitPrice: 150,
      categoryIds: ['categoria'], isDraft: true, status: 'draft', hasVariations: true,
      images, variations: [{ ...firstVariation, images: [...images] }],
    });

    await act(async () => { expect(await result.current.saveVariation(newVariation)).toBe(true); });
    expect(persisted?.images).toEqual(images);
    expect(persisted?.variations?.[0].images).toEqual(images.slice(0, 15));
    expect(persisted?.variations?.[1].id).toBe('second');
    expect(result.current.formData.images).toEqual(images);
    expect(result.current.formData.variations?.[0].images).toEqual(images.slice(0, 15));
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Todas continuam na galeria do produto.'));
  });

  it('não corta uma galeria própria da variação que não corresponde à galeria do produto', async () => {
    const images = Array.from({ length: 28 }, (_, index) => `https://images.test/${index}.webp`);
    const ownImages = [...images].reverse();
    mocks.saveProduct.mockImplementation(async (product: Product) => {
      validateProductImageLimits(product);
      return 'draft-id';
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderDraft({
      id: 'draft-id', name: 'Armário', unitPrice: 150, categoryIds: ['categoria'],
      isDraft: true, status: 'draft', hasVariations: true, images,
      variations: [{ ...firstVariation, images: ownImages }],
    });

    await act(async () => { expect(await result.current.saveVariation(newVariation)).toBe(false); });
    expect(result.current.formData.images).toEqual(images);
    expect(result.current.formData.variations?.[0].images).toEqual(ownImages);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it.each([false, true])('mantém a identidade e a versão confirmadas no próximo salvamento; produto novo=%s', async (isNew) => {
    const originalVersion = '2026-12-02T16:00:00.000Z';
    const confirmedVersion = '2026-12-02T16:01:00.000Z';
    const id = '9b2ec3b1-8629-4514-b38b-3894fb33719f';
    let serverVersion = isNew ? undefined : originalVersion;
    const attempts: Array<{ id?: string; updatedAt?: string; isDraft?: boolean; variations?: Variation[] }> = [];
    mocks.saveProduct.mockImplementation(async (product: Product) => {
      attempts.push({ id: product.id, updatedAt: product.updatedAt, isDraft: product.isDraft,
        variations: product.variations });
      if (product.updatedAt !== serverVersion) throw new Error('Conflito de versão');
      serverVersion = confirmedVersion;
      product.updatedAt = confirmedVersion;
      return id;
    });
    const { result } = renderDraft({
      ...(isNew ? {} : { id, updatedAt: originalVersion }),
      name: 'Armário', unitPrice: 150, categoryIds: ['categoria'], mainSupplierId: 'fornecedor',
      productKind: 'normal', itemType: 'product', unit: 'UN',
      isDraft: true, status: 'draft', hasVariations: true,
      variations: [firstVariation],
    });

    await act(async () => { expect(await result.current.saveVariation(newVariation)).toBe(true); });
    expect(result.current.formData).toMatchObject({ id, updatedAt: confirmedVersion,
      variations: [firstVariation, newVariation] });

    await act(async () => {
      expect(await result.current.draft.autoSaveDraft({ ...result.current.formData, description: 'Nova descrição' })).toBe(true);
    });
    expect(attempts[1]).toMatchObject({ id, updatedAt: confirmedVersion, isDraft: true });
    await act(async () => { expect(await result.current.submit.handleSubmit(false, false)).toBe(true); });
    expect(attempts[2]).toMatchObject({ id, updatedAt: confirmedVersion, isDraft: false,
      variations: [expect.objectContaining({ id: 'first' }), expect.objectContaining({ id: 'second' })] });
  });

  it('preserva alterações feitas no formulário enquanto o rascunho está sendo salvo', async () => {
    const id = '9b2ec3b1-8629-4514-b38b-3894fb33719f';
    let finish!: () => void;
    mocks.saveProduct.mockImplementation(async (product: Product) => {
      await new Promise<void>((resolve) => { finish = resolve; });
      product.updatedAt = '2026-12-02T16:01:00.000Z';
      return id;
    });
    const { result } = renderDraft({
      id, updatedAt: '2026-12-02T16:00:00.000Z', name: 'Armário', unitPrice: 150,
      categoryIds: ['categoria'], isDraft: true, status: 'draft', hasVariations: true,
      variations: [firstVariation],
    });
    let pending!: Promise<boolean>;
    act(() => { pending = result.current.saveVariation(newVariation); });
    await waitFor(() => expect(mocks.saveProduct).toHaveBeenCalledOnce());
    act(() => result.current.setFormData((previous) => ({ ...previous, description: 'Editada durante o salvamento' })));
    await act(async () => { finish(); expect(await pending).toBe(true); });
    expect(result.current.formData).toMatchObject({
      id, updatedAt: '2026-12-02T16:01:00.000Z', description: 'Editada durante o salvamento',
      variations: [firstVariation, newVariation],
    });
  });
});
