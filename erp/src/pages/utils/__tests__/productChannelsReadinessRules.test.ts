import { describe, expect, it } from 'vitest';
import { buildProductChannelsReadinessSummary } from '../../../../../shared-utils/productChannelsReadinessRules';

describe('buildProductChannelsReadinessSummary', () => {
  it('avalia ERP e Catálogo globalmente para produto simples', () => {
    const summary = buildProductChannelsReadinessSummary({
      name: 'Balcão 70 cm',
      description: 'Balcão compacto para cooktop.',
      unitPrice: 329,
      categoryIds: ['cat-balcoes'],
      mainSupplierId: 'sup-1',
      productKind: 'normal',
      images: ['https://example.com/foto.jpg'],
      width: 70,
      height: 85,
      depth: 52,
      technicalValues: { Marca: 'Fiorello', 'Modelo/Linha': 'Vollare', 'Profundidade total': 52 },
    });

    expect(summary.isMultiVariation).toBe(false);
    expect(summary.showErpChannel).toBe(true);
    expect(summary.showCatalogChannel).toBe(true);
    expect(summary.erpReady).toBe(true);
    expect(summary.catalogReady).toBe(true);
    expect(summary.variations).toEqual([]);
  });

  it('avalia requisitos individuais de ERP e Catálogo por variação quando há 2+ variações', () => {
    const summary = buildProductChannelsReadinessSummary(
      {
        name: 'Cozinha Modulada 6 Peças Vollare New',
        description: 'Cozinha modular completa.',
        isDraft: true,
        status: 'draft',
        hasVariations: true,
        categoryIds: ['cat-cozinha'],
        mainSupplierId: 'sup-fiorello',
        productKind: 'normal',
        width: 240,
        height: 210,
        depth: 52,
        images: ['https://example.com/cozinha.jpg'],
        technicalValues: {
          Marca: 'Fiorello',
          'Modelo/Linha': 'Vollare New',
          'Profundidade total': 52,
        },
        variableTechnicalFields: ['Modelo/Linha'],
        variations: [
          {
            id: 'var-1',
            sku: '0001-01',
            name: 'Preto',
            unitPrice: 2474,
            syncUnitPrice: false,
            images: ['https://example.com/preto.jpg'],
            technicalValues: { 'Modelo/Linha': 'Vollare New' },
          },
          {
            id: 'var-2',
            sku: '0001-02',
            name: 'Freijó/Off White',
            unitPrice: 0,
            syncUnitPrice: false,
            images: [],
            technicalValues: { 'Modelo/Linha': '' },
          },
        ],
      },
      {
        categoryRequirements: [{ name: 'Modelo/Linha', requiredCategoryIds: ['cat-cozinha'] }],
        categoryRequirementsVerified: true,
      }
    );

    expect(summary.isMultiVariation).toBe(true);
    expect(summary.variations).toHaveLength(2);
    expect(summary.variations[0].erpReady).toBe(true);
    expect(summary.variations[0].catalogReady).toBe(true);
    expect(summary.variations[1].erpReady).toBe(false);
    expect(summary.variations[1].catalogReady).toBe(false);
    expect(summary.erpReady).toBe(false);
    expect(summary.catalogReady).toBe(false);
    expect(summary.variations[1].erpItems.find((i) => i.id === 'unitPrice')?.ready).toBe(false);
    expect(summary.variations[1].catalogItems.find((i) => i.id === 'categoryCharacteristics')?.ready).toBe(false);
  });

  it('oculta canal ERP em Salvados e Catálogo quando usuário for estoquista', () => {
    const salvadoSummary = buildProductChannelsReadinessSummary({
      name: 'Roupeiro Salvado',
      productKind: 'salvado',
      status: 'published',
    });
    expect(salvadoSummary.showErpChannel).toBe(false);
    expect(salvadoSummary.showCatalogChannel).toBe(true);

    const stockistSummary = buildProductChannelsReadinessSummary(
      { name: 'Mesa Jantar' },
      { isStockistOnly: true }
    );
    expect(stockistSummary.showErpChannel).toBe(true);
    expect(stockistSummary.showCatalogChannel).toBe(false);
  });
});
