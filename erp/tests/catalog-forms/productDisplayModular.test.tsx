import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('next/image', () => ({
  default: ({ src, alt, priority: _priority, ...rest }: any) => <img src={src} alt={alt} {...rest} />,
}));
vi.mock('../../../digital-catalog/node_modules/next/image.js', () => ({
  default: ({ src, alt, priority: _priority, ...rest }: any) => <img src={src} alt={alt} {...rest} />,
}));
vi.mock('../../../digital-catalog/node_modules/next/dist/client/image-component.js', () => ({
  Image: ({ src, alt, priority: _priority, ...rest }: any) => <img src={src} alt={alt} {...rest} />,
}));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: any) => <div>{children}</div>,
  DialogTrigger: ({ children }: any) => <div>{children}</div>,
  DialogContent: ({ children }: any) => <div>{children}</div>,
  DialogHeader: ({ children }: any) => <div>{children}</div>,
  DialogTitle: ({ children }: any) => <div>{children}</div>,
}));
vi.mock('@/components/ui/CatalogProductImage', () => ({
  CatalogProductImage: ({ src, alt }: any) => <img src={src} alt={alt} />,
}));
vi.mock('@/hooks/use-cart', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/hooks/use-admin-mode', () => ({ useAdminMode: () => ({ isAdminMode: false }) }));
vi.mock('@/services/whatsapp', () => ({ sendProductInterest: vi.fn() }));
vi.mock('@/features/analytics/trackCatalogEvent', () => ({ trackCatalogEvent: vi.fn() }));
vi.mock('@/features/products/components/admin-product-modal', () => ({
  AdminProductModal: () => null,
}));
vi.mock('@/features/products/components/delivery-pickup-info', () => ({
  DeliveryPickupInfo: () => <div>Entrega e retirada</div>,
}));
vi.mock('@/components/sections/advantages-section', () => ({
  AdvantagesSection: () => <div>Vantagens</div>,
}));
vi.mock('@/features/products/components/ProductGallery', () => ({
  ProductGallery: () => <div>Galeria</div>,
}));
vi.mock('@/features/products/components/ProductVariantSelector', () => ({
  ProductVariantSelector: () => <div>Variações</div>,
}));
vi.mock('@/features/products/hooks/useProductViewTracking', () => ({
  useProductViewTracking: vi.fn(),
}));
vi.mock('@/features/products/hooks/useProductShare', () => ({
  useProductShare: () => ({
    handleWhatsApp: vi.fn(),
    handleShareWhatsApp: vi.fn(),
    handleCopyLink: vi.fn(),
  }),
}));
vi.mock('@/features/products/hooks/useProductPageDisplayState', () => ({
  useProductPageDisplayState: ({ product }: any) => ({
    activeVarId: null,
    activeVariation: null,
    displayTitle: product.name,
    displayPrice: product.price,
    displayPromoPrice: product.promo_price ?? null,
    displayPromotion: null,
    displayDescription: product.description || 'Descrição teste',
    displayWidth: null,
    displayDepth: null,
    displayHeight: null,
    displayThickness: null,
    displayImages: ['https://img.test/produto.jpg'],
    activeImage: 'https://img.test/produto.jpg',
    activeIndex: 0,
    setActiveImage: vi.fn(),
    setActiveIndex: vi.fn(),
    technicalSpecs: [],
  }),
}));

import { resolveProductPricing } from '@/features/products/utils/productPricing';
import { PromoDiscountBadgeRow } from '@/features/products/components/shared/PromoDiscountBadgeRow';
import { ProductCard } from '@/features/products/components/product-card';
import ProductPageContent from '@/features/products/components/product-page-content';

afterEach(() => cleanup());

describe('digital-catalog modular product display components', () => {
  it('resolveProductPricing calcula desconto, preço efetivo e parcela em 10x', () => {
    expect(resolveProductPricing(1000, 750)).toEqual({
      hasPromo: true,
      displayPrice: 750,
      originalPrice: 1000,
      discountPercent: 25,
      installmentValue: 75,
    });
    expect(resolveProductPricing(1000, 0)).toEqual({
      hasPromo: false,
      displayPrice: 1000,
      originalPrice: undefined,
      discountPercent: 0,
      installmentValue: 100,
    });
  });

  it('PromoDiscountBadgeRow aplica estilo laranja em salvados e verde nos demais', () => {
    const { container, rerender } = render(
      <PromoDiscountBadgeRow originalPrice={1000} currentPrice={800} isSalvados />
    );
    expect(container.textContent).toContain('20% OFF');
    expect(container.querySelector('.text-orange-500')).toBeTruthy();

    rerender(<PromoDiscountBadgeRow originalPrice={1000} currentPrice={800} isSalvados={false} />);
    expect(container.querySelector('.text-\\[\\#00A650\\]')).toBeTruthy();
  });

  it('ProductCard e ProductPageContent renderizam selos, preços e ações de compra', () => {
    render(
      <ProductCard
        product={{
          id: 'prod-1',
          name: 'Mesa Capri',
          slug: 'mesa-capri',
          price: 1000,
          promo_price: 800,
          image: 'https://img.test/mesa.jpg',
          opportunity: {
            name: 'Mega Liquidação',
            slug: 'liquidacao',
            badge_color: 'bg-amber-400',
            border_color: 'border-amber-400',
          },
        }}
      />
    );
    expect(screen.getByText('Mesa Capri')).toBeTruthy();
    expect(screen.getByText('20% OFF')).toBeTruthy();
    expect(screen.getByAltText('Mega Liquidação').getAttribute('src')).toBe(
      '/images/mega-liquidacao-badge.png'
    );

    cleanup();

    render(
      <ProductPageContent
        initialProduct={{
          id: 'prod-1',
          name: 'Mesa Capri',
          slug: 'mesa-capri',
          price: 1000,
          promo_price: 800,
          description: 'Mesa em madeira maciça.',
          opportunities: {
            name: 'Mega Liquidação',
            slug: 'liquidacao',
            observations: 'Oferta válida enquanto durar o estoque.',
          },
        }}
        technicalSpecifications={[]}
        buttonStyleSetting="standard"
      />
    );
    expect(screen.getByText('Mesa em madeira maciça.')).toBeTruthy();
    expect(screen.getByText('Aviso Importante (Mega Liquidação)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Adicionar ao Carrinho/i })).toHaveLength(2);
  });
});
