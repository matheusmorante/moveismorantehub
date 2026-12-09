import { describe, expect, it } from 'vitest';
import { buildMobileProductSavePayload } from '../../domain/productSavePayload';
import { mapMobileProductRow } from '../products/mobileProductRowMapper';

describe('versão de rascunho de produto no aplicativo', () => {
  it('reabre com a versão atual do banco e envia essa versão no próximo salvamento', () => {
    const id = '9b2ec3b1-8629-4514-b38b-3894fb33719f';
    const previousVersion = '2026-12-02T16:00:00.000Z';
    const currentVersion = '2026-12-02T16:01:00.000Z';
    const product = mapMobileProductRow({
      id, name: 'Armário', code: '123', is_draft: true, status: 'draft',
      updated_at: currentVersion, item_type: 'product', product_variations: [],
      technical_specs: { draftProduct: {
        id, name: 'Armário', isDraft: true, updated_at: previousVersion,
        updatedAt: previousVersion, description: 'Descrição do rascunho',
        variations: [{ id: 'variation-1', name: 'Branco', sku: '123-01', unitPrice: 150 }],
      } },
    }, 0, new Map(), false);

    expect(product).toMatchObject({
      id, updated_at: currentVersion, updatedAt: currentVersion,
      description: 'Descrição do rascunho',
      variations: [expect.objectContaining({ id: 'variation-1' })],
    });
    const payload = buildMobileProductSavePayload({
      validated: product, product, productCode: product.code,
      operation: { operationId: null, saveUpdatedAt: '2026-12-02T16:02:00.000Z' },
      savedProductId: product.id, savedProductVersion: product.updated_at || product.updatedAt,
      clientProductId: null, saveAsDraft: true,
    });
    expect(payload).toMatchObject({ id, updated_at: currentVersion, updatedAt: currentVersion });
  });
});
