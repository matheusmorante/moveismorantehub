'use client';

import Link from 'next/link';
import Image from 'next/image';
import { CatalogProductImage } from '@/components/ui/CatalogProductImage';
import { cn } from '@/lib/utils';
import type { OpportunityVisualMeta } from '@/features/products/utils/opportunityDisplay';
import { CatalogAdminEditButton } from '../shared/CatalogAdminEditButton';

const BADGE_ANIMATION_CLASSES: Record<string, string> = {
  none: '',
  bounce: 'animate-bounce',
  subtle: '',
  highlighted: 'animate-pulse',
  pulse: 'animate-pulse',
};

interface ProductCardImageProps {
  productName: string;
  productSlug: string;
  imageSrc: string;
  opportunityVisual: OpportunityVisualMeta | null;
  badgeAnimation?: string;
  showAdminEdit: boolean;
  onProductClick: () => void;
  onEditClick: (event: React.MouseEvent) => void;
}

/**
 * Renders the product card media frame, quick admin edit button, and opportunity seal overlay.
 */
export function ProductCardImage({
  productName,
  productSlug,
  imageSrc,
  opportunityVisual,
  badgeAnimation,
  showAdminEdit,
  onProductClick,
  onEditClick,
}: ProductCardImageProps) {
  const animationClass = BADGE_ANIMATION_CLASSES[badgeAnimation || 'pulse'] ?? 'animate-pulse';
  const adminEditOffsetClass = opportunityVisual?.badgeImage
    ? 'top-20'
    : opportunityVisual
      ? 'top-9'
      : 'top-2';

  return (
    <>
      <Link href={`/produto/${productSlug}`} prefetch={false} className="block w-full min-w-0" onClick={onProductClick}>
        <div className="relative aspect-[4/3] overflow-hidden bg-gray-50/30 p-3 sm:p-4">
          <div className="relative w-full h-full">
            <CatalogProductImage
              src={imageSrc}
              alt={productName}
              size="medium"
              fill
              className="object-contain"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            />
          </div>
          {showAdminEdit && (
            <CatalogAdminEditButton
              variant="card-overlay"
              onClick={onEditClick}
              className={adminEditOffsetClass}
            />
          )}
        </div>
      </Link>

      {opportunityVisual &&
        (opportunityVisual.badgeImage ? (
          <Image
            src={opportunityVisual.badgeImage.src}
            alt={opportunityVisual.badgeImage.alt}
            width={opportunityVisual.badgeImage.width}
            height={opportunityVisual.badgeImage.height}
            sizes="140px"
            className="pointer-events-none absolute right-0 top-0 z-10 h-auto w-[40%] max-w-[140px]"
          />
        ) : (
          <span
            className={cn(
              'pointer-events-none absolute right-0 top-0 z-10 max-w-full px-2 py-1 text-right text-[10px] font-black uppercase leading-tight tracking-normal bg-primary text-white',
              animationClass
            )}
            style={
              opportunityVisual.backgroundColor === 'inherit'
                ? undefined
                : { backgroundColor: opportunityVisual.backgroundColor }
            }
          >
            {opportunityVisual.label}
          </span>
        ))}
    </>
  );
}
