// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../services/imageClipboardUtils', () => ({
  copyImageUrlToClipboard: vi.fn(),
}));
vi.mock('../../../services/rendering/postProductPhotoCollector', () => ({
  collectAvailableProductPhotos: () => ['https://img.test/1.jpg', 'https://img.test/2.jpg'],
}));
vi.mock('../../../services/postOfficialAssetConstants', () => ({
  OFFICIAL_PRICING_CONTAINER_EXAMPLE_URL: '/images/pricing-example.png',
  OFFICIAL_FOOTER_BENEFITS_URL: '/images/footer-benefits.png',
}));
vi.mock('../../../services/rendering/postOfficialAssetResolver', () => ({
  resolveOpportunityBadgeVisual: () => null,
}));

import { PromptCopyableImagesList } from '../PromptCopyableImagesList';
import { PromptImagesStrip } from '../PromptImagesStrip';

afterEach(() => cleanup());

describe('PromptPreview modular components', () => {
  const productImages: any = {
    primary: { url: 'https://img.test/1.jpg', variationName: 'Carvalho' },
    openView: { url: 'https://img.test/2.jpg' },
    primaryVariation: { id: 'var-1', name: 'Carvalho' },
    variations: [{ variationId: 'var-2', variationName: 'Off White', url: 'https://img.test/3.jpg' }],
  };

  it('PromptImagesStrip transiciona de null para renderizado sem erro de ordem de hooks e abre modal de troca', () => {
    const onChangePrimary = vi.fn();
    const { rerender } = render(
      <PromptImagesStrip product={null} productImages={null} onChangePrimary={onChangePrimary} />
    );

    expect(screen.queryByText('Imagens do produto para IA')).toBeNull();

    rerender(
      <PromptImagesStrip
        product={{ id: 'prod-1' }}
        productImages={productImages}
        opportunityName="Mega Liquidação"
        onChangePrimary={onChangePrimary}
      />
    );

    expect(screen.getByText('Imagens do produto para IA')).toBeTruthy();
    expect(screen.getByText('Oportunidade: Mega Liquidação')).toBeTruthy();

    const changeButtons = screen.getAllByRole('button', { name: /Trocar/i });
    fireEvent.click(changeButtons[0]);
    expect(screen.getByText('Trocar Imagem Principal (PRIMARY)')).toBeTruthy();
  });

  it('PromptCopyableImagesList renderiza os cards e abre o modal de imagem secundária', () => {
    const onChangeOpenView = vi.fn();
    render(
      <PromptCopyableImagesList
        productImages={productImages}
        officialAssets={null}
        product={{ id: 'prod-1' }}
        onChangeOpenView={onChangeOpenView}
      />
    );

    expect(screen.getByText('Assets para colar no ChatGPT/OpenAI')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Trocar Foto/i }));
    expect(screen.getByText('Trocar Imagem Secundária')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remover imagem secundária' }));
    expect(onChangeOpenView).toHaveBeenCalledWith(null);
  });
});
