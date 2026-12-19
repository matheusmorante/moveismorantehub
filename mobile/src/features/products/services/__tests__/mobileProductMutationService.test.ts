import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  triggerMetaCatalogSync: vi.fn(),
}));

vi.mock('../../../../services/supabaseClient', () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
  },
}));

vi.mock('../catalog/mobileProductMetaCatalogSyncService', () => ({
  triggerMobileProductMetaCatalogSync: mocks.triggerMetaCatalogSync,
}));

vi.mock('../../../../../../shared-utils/productCategoryRequiredAttributes', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('../../../../../../shared-utils/productCategoryRequiredAttributes')
  >();
  return {
    ...actual,
    fetchRequiredProductCategoryAttributes: vi.fn().mockResolvedValue([]),
  };
});

import {
  deleteMobileProduct,
  moveMobileProductToTrash,
  restoreMobileProductFromTrash,
  saveMobileProduct,
} from '../products/mobileProductMutationService';
import { fetchRequiredProductCategoryAttributes } from '../../../../../../shared-utils/productCategoryRequiredAttributes';

let query: any;

import { registerSaveAttributesAndAliasesCases } from './mutation-service-cases/saveAttributesAndAliasesCases';
import { registerSaveGalleryAndDraftVersionCases } from './mutation-service-cases/saveGalleryAndDraftVersionCases';
import { registerSavePricingCompositionAndMetaCases } from './mutation-service-cases/savePricingCompositionAndMetaCases';
describe('deleteMobileProduct', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({
      data: { success: true, code: 'product_deleted', message: 'Produto excluído com sucesso.' },
      error: null,
    });
  });

  it('discards drafts through the permission and reference checked ERP RPC', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174000';

    await expect(deleteMobileProduct(productId, true)).resolves.toMatchObject({
      success: true,
      code: 'product_deleted',
    });

    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith('delete_unreferenced_product', {
      p_product_id: productId,
    });
    expect(mocks.triggerMetaCatalogSync).not.toHaveBeenCalled();
  });

  it('reconcilia a Meta ao excluir um produto confirmado no app', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174000';
    mocks.rpc.mockResolvedValueOnce({ data: { success: true, code: 'moved_to_trash' }, error: null });

    await deleteMobileProduct(productId);

    expect(mocks.rpc).toHaveBeenCalledWith('move_product_to_trash', { p_product_id: productId });
    expect(mocks.triggerMetaCatalogSync).toHaveBeenCalledWith(productId);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it.each([
    { success: false, code: 'permission_denied', message: 'Seu perfil não permite excluir produtos.' },
    { success: false, code: 'product_in_use', message: 'Produto possui vínculos ou histórico.' },
  ])('surfaces an unsuccessful RPC result without a direct-delete fallback (%o)', async (result) => {
    mocks.rpc.mockResolvedValueOnce({ data: result, error: null });

    await expect(deleteMobileProduct('123e4567-e89b-42d3-a456-426614174000', true)).rejects.toThrow(
      result.message
    );

    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });

  it('rejects invalid draft identifiers before any database call', async () => {
    await expect(deleteMobileProduct('not-a-uuid', true)).rejects.toThrow('ID do produto inválido.');
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe('moveMobileProductToTrash', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({
      data: { success: true, code: 'moved_to_trash', message: 'Produto movido com sucesso.' },
      error: null,
    });
  });

  it('uses the transactional ERP RPC and schedules Meta sync only after confirmed success', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174000';

    await expect(moveMobileProductToTrash(productId)).resolves.toMatchObject({
      success: true,
      code: 'moved_to_trash',
    });

    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith('move_product_to_trash', {
      p_product_id: productId,
    });
    expect(mocks.triggerMetaCatalogSync).toHaveBeenCalledWith(productId);
  });

  it.each([
    {
      success: false,
      code: 'permission_denied',
      message: 'Seu perfil não possui permissão para mover produtos para a lixeira.',
    },
    {
      success: false,
      code: 'product_in_use',
      message: 'O produto possui vínculos e deve permanecer ativo.',
    },
  ])('does not synchronize or fall back when the RPC rejects the operation (%o)', async (result) => {
    mocks.rpc.mockResolvedValueOnce({ data: result, error: null });

    await expect(moveMobileProductToTrash('123e4567-e89b-42d3-a456-426614174000')).rejects.toThrow(
      result.message
    );

    expect(mocks.triggerMetaCatalogSync).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects invalid IDs before calling the backend', async () => {
    await expect(moveMobileProductToTrash('not-a-uuid')).rejects.toThrow('ID do produto inválido.');
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.triggerMetaCatalogSync).not.toHaveBeenCalled();
  });
});

describe('restoreMobileProductFromTrash', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({
      data: { success: true, code: 'restored', message: 'Produto restaurado.' },
      error: null,
    });
  });

  it('calls the protected ERP RPC and synchronizes Meta only after success', async () => {
    const productId = '123e4567-e89b-42d3-a456-426614174000';

    await expect(restoreMobileProductFromTrash(productId)).resolves.toMatchObject({
      success: true,
      code: 'restored',
    });

    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith('restore_product_from_trash', {
      p_product_id: productId,
    });
    expect(mocks.triggerMetaCatalogSync).toHaveBeenCalledWith(productId);
  });

  it.each([
    {
      success: false,
      code: 'permission_denied',
      message: 'Seu perfil não possui permissão para restaurar produtos da lixeira.',
    },
    { success: false, code: 'not_in_trash', message: 'Este produto não está na lixeira.' },
  ])('does not synchronize or fall back when the RPC rejects restoration (%o)', async (result) => {
    mocks.rpc.mockResolvedValueOnce({ data: result, error: null });

    await expect(
      restoreMobileProductFromTrash('123e4567-e89b-42d3-a456-426614174000')
    ).rejects.toThrow(result.message);

    expect(mocks.triggerMetaCatalogSync).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects invalid IDs before calling the backend', async () => {
    await expect(restoreMobileProductFromTrash('not-a-uuid')).rejects.toThrow(
      'ID do produto inválido.'
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.triggerMetaCatalogSync).not.toHaveBeenCalled();
  });

  it('times out a restoration RPC that does not settle', async () => {
    vi.useFakeTimers();
    mocks.rpc.mockReturnValueOnce(new Promise(() => {}));
    const restoration = restoreMobileProductFromTrash('123e4567-e89b-42d3-a456-426614174000');

    try {
      const rejection = expect(restoration).rejects.toThrow(
        'A operação expirou. Verifique a conexão e tente novamente.'
      );
      await vi.advanceTimersByTimeAsync(10_001);
      await rejection;
    } finally {
      vi.useRealTimers();
    }

    expect(mocks.triggerMetaCatalogSync).not.toHaveBeenCalled();
  });
});

describe('saveMobileProduct', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchRequiredProductCategoryAttributes).mockResolvedValue([]);
    query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      filter: vi.fn(() => query),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      neq: vi.fn(() => query),
      in: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    mocks.from.mockReturnValue(query);
    mocks.rpc.mockResolvedValue({ data: 'saved-product-id', error: null });
  });

  const ctx = { mocks, getQuery: () => query };
  registerSaveAttributesAndAliasesCases(ctx);
  registerSaveGalleryAndDraftVersionCases(ctx);
  registerSavePricingCompositionAndMetaCases(ctx);
});
