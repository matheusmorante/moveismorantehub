import { describe, expect, it } from 'vitest';
import {
  filterOpportunitiesForProductKind,
  findSalvadoOpportunity,
  isSalvadoOpportunity,
} from '../../../../../../../../shared-utils/productOpportunityRules';
import { collectAvailableProductPhotos } from '../rendering/postProductPhotoCollector';
import { buildCopyablePostAssets } from '../../components/PromptPreview/buildCopyablePostAssets';
import {
  OFFICIAL_LIQUIDACAO_BADGE_URL,
  OFFICIAL_MORANTE_LOGO_URL,
} from '../rendering/postOfficialAssetConstants';

describe('modularização de oportunidades e coletores de mídia', () => {
  const opportunities = [
    { id: 'opp-liq', name: 'Mega Liquidação' },
    { id: 'opp-salv', name: 'Queima dos Salvados' },
    { id: 'opp-ult', name: 'Última Unidade' },
  ];

  it('identifica e filtra oportunidades por origem do estoque sem duplicação', () => {
    expect(isSalvadoOpportunity(opportunities[1])).toBe(true);
    expect(isSalvadoOpportunity(opportunities[0])).toBe(false);
    expect(findSalvadoOpportunity(opportunities)?.id).toBe('opp-salv');
    expect(filterOpportunitiesForProductKind(opportunities, 'normal').map((o) => o.name)).toEqual([
      'Mega Liquidação',
      'Última Unidade',
    ]);
    expect(filterOpportunitiesForProductKind(opportunities, 'salvado')).toHaveLength(3);
  });

  it('coleta todas as fotos disponíveis sem duplicar URLs repetidas', () => {
    const photos = collectAvailableProductPhotos({
      image_url: 'https://cdn.test/main.jpg',
      images: ['https://cdn.test/main.jpg', { url: 'https://cdn.test/open.jpg' }],
      photos: [['thumb', 'https://cdn.test/detail.jpg']],
      product_images: [{ image_url: 'https://cdn.test/extra.jpg' }],
      variations: [
        {
          images: ['https://cdn.test/open.jpg', 'https://cdn.test/var1.jpg'],
          image_url: 'https://cdn.test/var1-thumb.jpg',
        },
      ],
    });

    expect(photos).toEqual([
      'https://cdn.test/main.jpg',
      'https://cdn.test/open.jpg',
      'https://cdn.test/detail.jpg',
      'https://cdn.test/extra.jpg',
      'https://cdn.test/var1.jpg',
      'https://cdn.test/var1-thumb.jpg',
    ]);
  });

  it('monta a lista de assets copiáveis com selo Mega Liquidação resolvido pela oportunidade', () => {
    const items = buildCopyablePostAssets({
      productImages: {
        primary: { url: 'https://cdn.test/main.jpg', variationName: 'Branco' } as any,
        openView: { url: 'https://cdn.test/open.jpg' } as any,
        primaryVariation: { id: 'var-1', name: 'Branco' } as any,
        variations: [
          { variationId: 'var-1', variationName: 'Branco', url: 'https://cdn.test/main.jpg' },
          { variationId: 'var-2', variationName: 'Freijó', url: 'https://cdn.test/freijo.jpg' },
        ],
      } as any,
      officialAssets: {
        logo: { name: 'Logo', url: OFFICIAL_MORANTE_LOGO_URL, role: 'OFFICIAL_ASSET' },
        badge: null,
      },
      product: {
        opportunity_id: '344ad767-a385-4854-8042-52c2623f4aef',
        opportunityName: 'Mega Liquidação',
      },
    });

    const badge = items.find((item) => item.id === 'badge');
    expect(badge).toBeDefined();
    expect(badge?.url).toBe(OFFICIAL_LIQUIDACAO_BADGE_URL);
    expect(badge?.title).toBe('Selo Mega Liquidação');
    expect(items.find((item) => item.id === 'open_view')?.canChange).toBe(true);
    expect(items.some((item) => item.id === 'var-var-1')).toBe(false);
    expect(items.some((item) => item.id === 'var-var-2')).toBe(true);
  });
});
