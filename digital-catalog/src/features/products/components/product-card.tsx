'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { useAdminMode } from '@/hooks/use-admin-mode';
import { isCatalogAdminUser } from '@/lib/admin';
import { cn } from '@/lib/utils';
import { sendProductInterest } from '@/services/whatsapp';
import { toast } from 'sonner';
import { AdminProductModal } from '@/features/products/components/admin-product-modal';
import { trackCatalogEvent } from '@/features/analytics/trackCatalogEvent';
import {
  defaultProductCardStyle,
  ProductCardStyle,
  productCardStyleClasses,
} from '@/lib/product-card-style';
import { resolveOpportunityVisualMeta } from '@/features/products/utils/opportunityDisplay';
import { resolveProductPricing } from '@/features/products/utils/productPricing';
import { ProductCardImage } from './card/ProductCardImage';
import { ProductCardPricing } from './card/ProductCardPricing';
import { ProductCardActions } from './card/ProductCardActions';

interface ProductCardProps {
  product: {
    id: string;
    name: string;
    slug: string;
    price: number;
    promo_price?: number;
    campaign?: {
      id: string;
      name: string;
      discount_percent: number;
      conditions?: string | null;
    } | null;
    image: string;
    promotion?: boolean;
    opportunity?: {
      name: string;
      slug?: string;
      badge_color: string;
      border_color: string;
      border_style?: string;
      badge_animation?: string;
      title_color?: string;
    } | null;
  };
  style?: ProductCardStyle;
}

/**
 * Product catalog grid card coordinating media preview, opportunity badge, pricing, and quick actions.
 */
export function ProductCard({ product, style = defaultProductCardStyle }: ProductCardProps) {
  const { addItem } = useCart();
  const { user } = useAuth();
  const { isAdminMode } = useAdminMode();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const showAdminEdit = isCatalogAdminUser(user?.email) && isAdminMode;
  const { displayPrice, originalPrice } = resolveProductPricing(product.price, product.promo_price);
  const opportunityVisual = resolveOpportunityVisualMeta(product.opportunity);
  const isSalvados = opportunityVisual?.kind === 'salvados';

  const handleEditClick = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsEditModalOpen(true);
  };

  const handleAddToCart = (event: React.MouseEvent) => {
    event.preventDefault();
    addItem({
      id: product.id,
      name: product.name,
      price: displayPrice,
      image: product.image,
      quantity: 1,
    });
    toast.success(`${product.name} adicionado ao carrinho!`);
  };

  const handleWhatsApp = (event: React.MouseEvent) => {
    event.preventDefault();
    sendProductInterest(product.name);
  };

  const handleTrackProductClick = () => {
    void trackCatalogEvent('product_click', product.id);
  };

  return (
    <Card
      className={cn(
        'group min-w-0 overflow-hidden bg-white text-left transition-all duration-300 relative h-full flex flex-col border-none shadow-xs hover:shadow-md',
        productCardStyleClasses.border_radius[style.border_radius]
      )}
    >
      <ProductCardImage
        productName={product.name}
        productSlug={product.slug}
        imageSrc={product.image}
        opportunityVisual={opportunityVisual}
        badgeAnimation={product.opportunity?.badge_animation || style.opportunity_emphasis}
        showAdminEdit={showAdminEdit}
        onProductClick={handleTrackProductClick}
        onEditClick={handleEditClick}
      />

      {showAdminEdit && (
        <AdminProductModal
          productId={product.id}
          isOpen={isEditModalOpen}
          onOpenChange={setIsEditModalOpen}
          onSuccess={() => window.location.reload()}
        />
      )}

      <ProductCardPricing
        productName={product.name}
        productSlug={product.slug}
        displayPrice={displayPrice}
        originalPrice={originalPrice}
        isSalvados={isSalvados}
        campaign={product.campaign}
        onProductClick={handleTrackProductClick}
      />

      <ProductCardActions
        buttonStyle={style.button_style}
        onAddToCart={handleAddToCart}
        onWhatsAppOrder={handleWhatsApp}
      />
    </Card>
  );
}
