'use client';

import Link from 'next/link';
import { CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import { PromoDiscountBadgeRow } from '../shared/PromoDiscountBadgeRow';

interface ProductCardPricingProps {
  productName: string;
  productSlug: string;
  displayPrice: number;
  originalPrice?: number;
  isSalvados: boolean;
  campaign?: {
    id: string;
    name: string;
    discount_percent: number;
  } | null;
  onProductClick: () => void;
}

/**
 * Displays the product card title, discount badge, campaign label, price, and installment note.
 */
export function ProductCardPricing({
  productName,
  productSlug,
  displayPrice,
  originalPrice,
  isSalvados,
  campaign,
  onProductClick,
}: ProductCardPricingProps) {
  return (
    <CardContent className="min-w-0 p-2 pb-1 flex-1 flex flex-col justify-between">
      <Link href={`/produto/${productSlug}`} prefetch={false} className="block min-w-0" onClick={onProductClick}>
        <h3
          className="w-full line-clamp-2 break-words font-bold text-black text-[14px] leading-snug transition-colors sm:text-[15px] lg:text-base [overflow-wrap:anywhere]"
          aria-label={productName}
          title={productName}
        >
          {productName}
        </h3>
      </Link>
      <div className="mt-1 space-y-0.5">
        <PromoDiscountBadgeRow
          originalPrice={originalPrice}
          currentPrice={displayPrice}
          isSalvados={isSalvados}
        />

        {campaign ? (
          <span
            className="block truncate text-[9px] font-bold text-blue-600"
            title="Desconto informativo, sujeito às condições da campanha."
          >
            Campanha: {campaign.name} · {campaign.discount_percent}%
          </span>
        ) : null}

        <div className="flex flex-col">
          <span className="whitespace-nowrap text-lg font-bold leading-none text-[#00A650] sm:text-xl lg:text-2xl">
            {formatCurrency(displayPrice)}
          </span>
        </div>
        <p className="break-words pt-1 text-[10px] font-semibold leading-snug text-muted-foreground">
          10x de{' '}
          <span className="font-bold text-blue-600">{formatCurrency(displayPrice / 10)}</span> sem
          juros no cartão
        </p>
      </div>
    </CardContent>
  );
}
