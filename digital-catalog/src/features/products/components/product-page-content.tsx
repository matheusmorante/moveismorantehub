'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { toast } from 'sonner';

import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { useAdminMode } from '@/hooks/use-admin-mode';
import { isCatalogAdminUser } from '@/lib/admin';
import { resolveOpportunityVisualMeta } from '@/features/products/utils/opportunityDisplay';
import { DeliveryPickupInfo } from '@/features/products/components/delivery-pickup-info';
import { AdvantagesSection } from '@/components/sections/advantages-section';
import { PaymentInfo } from '@/features/products/components/payment-info';
import { ProductGallery } from './ProductGallery';
import { ProductVariantSelector } from './ProductVariantSelector';
import { ProductPageBreadcrumb } from './product-page/ProductPageBreadcrumb';
import { ProductPageHeader } from './product-page/ProductPageHeader';
import { ProductPagePurchaseActions } from './product-page/ProductPagePurchaseActions';
import { ProductPageDetailsSection } from './product-page/ProductPageDetailsSection';

import { useProductViewTracking } from '../hooks/useProductViewTracking';
import {
  useProductPageDisplayState,
  type TechnicalSpecification,
} from '../hooks/useProductPageDisplayState';
import { useProductShare } from '../hooks/useProductShare';

const AdminProductModal = dynamic(
  () => import('@/features/products/components/admin-product-modal').then((module) => module.AdminProductModal),
  {
    ssr: false,
    loading: () => (
      <div role="status" aria-live="polite" className="text-sm font-medium text-gray-600">
        Carregando edição do produto...
      </div>
    ),
  }
);

interface ProductPageContentProps {
  initialProduct: any;
  technicalSpecifications: TechnicalSpecification[];
  buttonStyleSetting: 'standard' | 'rounded';
}

/**
 * Coordinates the catalog product detail page: gallery, header, purchase options, details, and mobile action bar.
 */
export default function ProductPageContent({
  initialProduct,
  technicalSpecifications,
  buttonStyleSetting,
}: ProductPageContentProps) {
  const [product] = useState<any>(initialProduct);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [hasOpenedEditModal, setHasOpenedEditModal] = useState(false);
  const [buttonStyle] = useState<'standard' | 'rounded'>(buttonStyleSetting);

  const { user } = useAuth();
  const { isAdminMode } = useAdminMode();
  const showAdminEdit = isCatalogAdminUser(user?.email) && isAdminMode;
  const { addItem } = useCart();

  useProductViewTracking(product?.id);

  const {
    activeVarId,
    activeVariation,
    displayTitle,
    displayPrice,
    displayPromoPrice,
    displayPromotion,
    displayDescription,
    displayWidth,
    displayDepth,
    displayHeight,
    displayThickness,
    displayImages,
    activeImage,
    activeIndex,
    setActiveImage,
    setActiveIndex,
    technicalSpecs,
  } = useProductPageDisplayState({
    product,
    technicalSpecifications,
  });

  const { handleWhatsApp, handleShareWhatsApp, handleCopyLink } = useProductShare({
    product,
    displayTitle,
    displayPrice,
    displayPromoPrice,
    displayWidth,
    displayDepth,
    displayHeight,
    displayThickness,
  });

  const handleAddToCart = () => {
    addItem({
      id: activeVariation ? `${product.id}-${activeVariation.id}` : product.id,
      name: displayTitle,
      price: displayPromoPrice ?? displayPrice,
      image: displayImages[0],
      quantity: 1,
    });
    toast.success(`${displayTitle} adicionado ao carrinho!`);
  };

  const currentOpportunity =
    product?.opportunities ||
    (product?.is_salvado ? { name: 'Salvados', slug: 'salvado' } : null);
  const opportunityVisual = resolveOpportunityVisualMeta(currentOpportunity);
  const isSalvados = opportunityVisual?.kind === 'salvados';

  return (
    <div className="bg-white min-h-screen">
      <div className="container mx-auto px-4 sm:px-8 md:px-12 lg:px-16 xl:px-24 py-6 md:py-10">
        <ProductPageBreadcrumb displayTitle={displayTitle} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-6 space-y-4">
            <ProductGallery
              displayImages={displayImages}
              displayTitle={displayTitle}
              activeImage={activeImage}
              activeIndex={activeIndex}
              setActiveImage={setActiveImage}
              setActiveIndex={setActiveIndex}
            />
          </div>

          <div className="lg:col-span-6 flex flex-col gap-6 lg:gap-8">
            <ProductPageHeader
              displayTitle={displayTitle}
              opportunityName={currentOpportunity?.name}
              opportunityVisual={opportunityVisual}
              buttonStyle={buttonStyle}
              showAdminEdit={showAdminEdit}
              onEditClick={() => {
                setHasOpenedEditModal(true);
                setIsEditModalOpen(true);
              }}
              onShareWhatsApp={handleShareWhatsApp}
              onCopyLink={handleCopyLink}
            />

            {hasOpenedEditModal && (
              <AdminProductModal
                productId={product?.id}
                isOpen={isEditModalOpen}
                onOpenChange={setIsEditModalOpen}
                onSuccess={() => window.location.reload()}
              />
            )}

            <div className="bg-gray-50/50 p-4 sm:p-6 rounded-2xl border border-gray-100 space-y-5">
              <PaymentInfo
                price={displayPromoPrice ?? displayPrice}
                originalPrice={displayPromoPrice != null ? displayPrice : undefined}
                isSalvados={isSalvados}
              />

              {displayPromotion ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-blue-900">
                  <p className="text-xs font-extrabold">
                    Campanha: {displayPromotion.name} · desconto informativo de{' '}
                    {displayPromotion.discount_percent}%
                  </p>
                  {displayPromotion.conditions ? (
                    <p className="mt-1 whitespace-pre-line text-[11px]">
                      {displayPromotion.conditions}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <ProductVariantSelector
                product={product}
                activeVariation={activeVariation}
                activeVarId={activeVarId}
              />

              <ProductPagePurchaseActions
                variant="desktop"
                buttonStyle={buttonStyle}
                onAddToCart={handleAddToCart}
                onWhatsApp={handleWhatsApp}
              />

              <div className="hidden lg:block h-px bg-gray-200/70 my-2" />
              <DeliveryPickupInfo />
            </div>
          </div>
        </div>

        <ProductPageDetailsSection
          product={product}
          displayDescription={displayDescription}
          displayWidth={displayWidth}
          displayDepth={displayDepth}
          displayHeight={displayHeight}
          displayThickness={displayThickness}
          technicalSpecs={technicalSpecs}
        />

        <div className="mt-12 -mx-6 sm:-mx-10 md:-mx-16 lg:-mx-24 xl:-mx-48 pb-16 lg:pb-0">
          <AdvantagesSection />
        </div>
      </div>

      <ProductPagePurchaseActions
        variant="mobile-bar"
        buttonStyle={buttonStyle}
        onAddToCart={handleAddToCart}
        onWhatsApp={handleWhatsApp}
      />
    </div>
  );
}
