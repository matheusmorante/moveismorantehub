'use client';

import { cn, formatCurrency } from '@/lib/utils';

interface PromoDiscountBadgeRowProps {
  originalPrice?: number;
  currentPrice: number;
  isSalvados?: boolean;
}

/**
 * Displays the strikethrough original price alongside the computed percentage discount pill.
 */
export function PromoDiscountBadgeRow({
  originalPrice,
  currentPrice,
  isSalvados = false,
}: PromoDiscountBadgeRowProps) {
  if (!originalPrice || originalPrice <= currentPrice) return null;

  const discountPercent = Math.floor(((originalPrice - currentPrice) / originalPrice) * 100);

  return (
    <div className="flex min-h-4 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="shrink-0 whitespace-nowrap text-[10px] text-muted-foreground line-through">
        {formatCurrency(originalPrice)}
      </span>
      <span
        className={cn(
          'shrink-0 whitespace-nowrap rounded border px-1 text-[9px] font-bold',
          isSalvados
            ? 'border-orange-500 text-orange-500'
            : 'border-[#00A650] text-[#00A650]'
        )}
      >
        {discountPercent}% OFF
      </span>
    </div>
  );
}
