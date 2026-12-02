import { describe, expect, it } from 'vitest';
import type Product from '../../types/product.type';
import { createProductDraftSnapshot, isProductDraft, restoreProductDraft } from './drafts/productDraftSnapshot';
import { mapFromDB, mapToDB } from './mapping/productMapper';

const product: Product = {
  id: '9b2ec3b1-8629-4514-b38b-3894fb33719f', code: 'TEST_AUT_DRAFT', name: 'Armário',
  description: 'Descrição', unitPrice: 500, unit: 'UN', itemType: 'product', active: false,
  isDraft: true, status: 'draft', variations: [{
    id: '8a3f4c19-588b-48e4-a0d3-d3d5139cfe20', name: 'Armário Azul', title: 'Título próprio',
    sku: 'TEST_AUT_DRAFT-01', stock: 0, unitPrice: 450, promoPrice: 0, costPrice: 240,
    active: false, attributes: [{ name: 'Cor', value: 'Azul', showName: false }],
    description: 'Descrição manual', technicalValues: { Altura: '180', Montagem: false },
    images: ['https://example.test/foto.jpg'], width: 80, height: 180, depth: 50, weight: 25,
    pkgWidth: 85, syncWidth: false, syncHeight: true, syncDepth: false, syncWeight: false,
    syncDescription: false, syncUnitPrice: false, syncPromoPrice: false, syncCostPrice: false,
    syncFiscal: false, fiscal: { ncm: '94035000' }, minStock: 2, freightCost: 10, ipiPercent: 3,
  }],
};

describe('persistência completa do rascunho', () => {
  it.each([
    { isDraft: true },
    { is_draft: true },
    { status: 'draft' },
  ])('reconhece rascunho pela marcação persistida: %o', (draftState) => {
    expect(isProductDraft(draftState)).toBe(true);
  });

  it('não classifica produto oculto como rascunho', () => {
    expect(isProductDraft({ status: 'hidden', isDraft: false, is_draft: false })).toBe(false);
  });

  it('mantém o status individual de uma variação concluída dentro do pai ainda rascunho', () => {
    const snapshot = createProductDraftSnapshot({ ...product,
      variations: [{ ...product.variations![0], status: 'hidden' }] });
    const reopened = restoreProductDraft({ ...product, technicalSpecs: { draftProduct: snapshot } });
    expect(reopened.status).toBe('draft');
    expect(reopened.variations?.[0]).toMatchObject({ status: 'hidden', active: false });
  });
  it('preserva o status do catálogo ao restaurar o snapshot de um cadastro em rascunho', () => {
    const snapshot = createProductDraftSnapshot(product);
    const reopened = restoreProductDraft({
      ...product,
      status: 'published',
      technicalSpecs: { draftProduct: snapshot },
    });
    expect(reopened).toMatchObject({ status: 'published', isDraft: true, active: false });
  });
  it('reabre todos os campos de variações novas mesmo sem registros normalizados', () => {
    const snapshot = createProductDraftSnapshot(product);
    const record = {
      ...mapToDB(product), id: product.id, product_variations: [], stock: 0,
      technical_specs: { draftProduct: snapshot }, updated_at: '2026-10-05T20:00:00Z',
    };
    const reopened = mapFromDB(JSON.parse(JSON.stringify(record)));
    expect(reopened.variations).toEqual(snapshot.variations);
    expect(reopened.updatedAt).toBe(record.updated_at);
    expect(reopened.active).toBe(false);
  });

  it('mantém a versão confirmada ao restaurar um snapshot criado pelo aplicativo', () => {
    const previousVersion = '2026-12-02T16:00:00.000Z';
    const currentVersion = '2026-12-02T16:01:00.000Z';
    const snapshot = createProductDraftSnapshot({ ...product, updatedAt: previousVersion,
      updated_at: previousVersion });
    const reopened = restoreProductDraft({ ...product, updatedAt: currentVersion,
      technicalSpecs: { draftProduct: snapshot } });

    expect(reopened.updatedAt).toBe(currentVersion);
    expect((reopened as Product & { updated_at?: string }).updated_at).toBe(currentVersion);
  });

  it('remove campos antigos de estoque inicial e não aninha snapshots anteriores', () => {
    const snapshot = createProductDraftSnapshot({
      ...product, launchInitialStock: true, initialStockEntries: [{ quantity: 5, unitCost: 10 }],
      technicalSpecs: { draftProduct: product },
      variations: [{ ...product.variations![0], launchInitialStock: true, initialStock: 5, initialCost: 10 } as any],
    });
    expect(snapshot).not.toHaveProperty('technicalSpecs');
    expect(snapshot).not.toHaveProperty('launchInitialStock');
    expect(snapshot).not.toHaveProperty('initialStockEntries');
    expect(snapshot.variations?.[0]).not.toHaveProperty('initialStock');
    expect(snapshot.variations?.[0]).not.toHaveProperty('launchInitialStock');
  });

  it('não persiste descontos auxiliares do produto pai no snapshot de rascunho', () => {
    const snapshot = createProductDraftSnapshot({
      ...product,
      unitPrice: 500,
      promoPrice: 400,
      discountPercent: '20',
      discountFixed: '100',
    });

    expect(snapshot).not.toHaveProperty('discountPercent');
    expect(snapshot).not.toHaveProperty('discountFixed');
    expect(snapshot).toMatchObject({ unitPrice: 500, promoPrice: 400 });
  });

  it('omite variationId nulo nos itens de composição do pai e das variações no snapshot', () => {
    const productComponent = { productId: 'component-product', variationId: null, quantity: 1 };
    const variationComponent = {
      productId: 'component-variation-product',
      variationId: null,
      quantity: 2,
    };
    const snapshot = createProductDraftSnapshot({
      ...product,
      comboItems: [productComponent],
      variations: [{ ...product.variations![0], comboItems: [variationComponent] }],
    });

    expect(snapshot.comboItems).toEqual([{ productId: 'component-product', quantity: 1 }]);
    expect(snapshot.variations?.[0].comboItems).toEqual([
      { productId: 'component-variation-product', quantity: 2 },
    ]);
  });

  it('saldo confirmado prevalece sobre a cópia do rascunho', () => {
    const result = restoreProductDraft({
      ...product, stock: 7, variations: [{ ...product.variations![0], stock: 7 }],
      technicalSpecs: { draftProduct: { ...product, stock: 99, variations: [{ ...product.variations![0], stock: 99 }] } },
    });
    expect(result.stock).toBe(7);
    expect(result.variations?.[0].stock).toBe(7);
  });

  it('restaura variações do snapshot ausentes da relação normalizada e preserva estoque confirmado', () => {
    const firstVariation = product.variations![0];
    const secondVariation = {
      ...firstVariation,
      id: 'ab5ff0b1-b443-4dd9-9af2-15e6058117a2',
      name: 'Armário Verde',
      sku: 'TEST_AUT_DRAFT-02',
      stock: 0,
    };
    const snapshot = createProductDraftSnapshot({
      ...product,
      variations: [firstVariation, secondVariation],
    });
    const mapped = mapFromDB({
      id: product.id,
      code: product.code,
      name: product.name,
      item_type: 'product',
      is_draft: true,
      status: 'draft',
      stock: 6,
      technical_specs: { draftProduct: snapshot },
      product_variations: [
        {
          id: firstVariation.id,
          product_id: product.id,
          sku: firstVariation.sku,
          name: firstVariation.name,
          stock: 6,
          active: false,
          price: firstVariation.unitPrice,
          use_parent_price: false,
        },
      ],
    });

    expect(mapped.variations).toHaveLength(2);
    expect(mapped.variations?.[0]).toMatchObject({ id: firstVariation.id, stock: 6 });
    expect(mapped.variations?.[1]).toMatchObject({ id: secondVariation.id, stock: 0 });
  });

  it('preserva detalhes sem coluna própria ao concluir e ignora o snapshot de rascunho', () => {
    const variation = product.variations![0];
    const payload = mapToDB({ ...product, isDraft: false, status: 'hidden' });
    expect(payload.technical_specs.draftProduct).toBeNull();
    const reopened = mapFromDB({
      ...payload, id: product.id, stock: 4,
      product_variations: [{ id: variation.id, product_id: product.id, sku: variation.sku,
        name: variation.name, price: 450, cost_price: 240, stock: 4, active: false,
        attributes: variation.attributes, image_url: variation.images!.join(','),
        use_parent_price: false, use_parent_promo_price: false, use_parent_description: false,
        description: variation.description, width: '80', height: '180', depth: '50' }],
    });
    expect(reopened.variations?.[0]).toMatchObject({
      title: variation.title, technicalValues: variation.technicalValues, fiscal: variation.fiscal,
      syncHeight: true, syncWidth: false, syncDepth: false, weight: 25, minStock: 2,
      costPrice: 240, stock: 4,
    });
  });

  it('reabre família composta concluída pelas linhas atuais quando draftProduct está vazio', () => {
    const ownVariationId = 'completed-composition-own-variation';
    const inheritedVariationId = 'completed-composition-inherited-variation';
    const ownComboItems = [{ productId: 'component-a', variationId: 'component-a-blue', quantity: 1 }];
    const inheritedComboItems = [{ productId: 'component-b', variationId: 'component-b-green', quantity: 2 }];

    const reopened = mapFromDB({
      id: 'completed-composition',
      code: 'KIT-FINAL',
      name: 'Kit finalizado',
      item_type: 'composition',
      is_combo: true,
      is_draft: false,
      has_variations: true,
      active: true,
      status: 'published',
      unit_price: 220,
      promo_price: 180,
      cost_price: 50,
      combo_items: [],
      technical_specs: {
        draftProduct: null,
        variationDetails: [
          { id: ownVariationId, syncCostPrice: false, costPrice: 40 },
          { id: inheritedVariationId, syncCostPrice: true },
        ],
      },
      product_variations: [
        {
          id: ownVariationId,
          product_id: 'completed-composition',
          sku: 'KIT-FINAL-01',
          name: 'Kit Azul',
          active: true,
          status: 'published',
          price: 165,
          promo_price: 140,
          cost_price: 31,
          use_parent_price: false,
          use_parent_promo_price: false,
          combo_items: ownComboItems,
          attributes: [],
        },
        {
          id: inheritedVariationId,
          product_id: 'completed-composition',
          sku: 'KIT-FINAL-02',
          name: 'Kit Verde',
          active: true,
          status: 'published',
          price: 99,
          promo_price: 88,
          cost_price: 22,
          use_parent_price: true,
          use_parent_promo_price: true,
          combo_items: inheritedComboItems,
          attributes: [],
        },
      ],
    });

    expect(reopened).toMatchObject({
      isDraft: false,
      itemType: 'composition',
      isCombo: true,
      hasVariations: true,
      unitPrice: 220,
      promoPrice: 180,
      status: 'published',
      technicalSpecs: { draftProduct: null },
    });
    expect(reopened.variations).toMatchObject([
      {
        id: ownVariationId,
        unitPrice: 165,
        promoPrice: 140,
        syncUnitPrice: false,
        syncPromoPrice: false,
        comboItems: ownComboItems,
      },
      {
        id: inheritedVariationId,
        unitPrice: 220,
        promoPrice: 180,
        syncUnitPrice: true,
        syncPromoPrice: true,
        comboItems: inheritedComboItems,
      },
    ]);
  });

  it('não cria variação DEFAULT sintética para rascunhos sem variações e normaliza status ao concluir', () => {
    const draftMapped = mapFromDB({
      id: product.id,
      code: '004033',
      name: 'Rascunho sem variação',
      item_type: 'product',
      is_draft: true,
      status: 'draft',
      product_variations: [],
    });
    expect(draftMapped.variations).toEqual([]);
    expect(draftMapped.hasVariations).toBe(false);

    const completedPayload = mapToDB({ ...product, isDraft: false, status: 'draft' });
    expect(completedPayload.is_draft).toBe(false);
    expect(completedPayload.status).toBe('hidden');
    expect(completedPayload.technical_specs.draftProduct).toBeNull();
  });
});
