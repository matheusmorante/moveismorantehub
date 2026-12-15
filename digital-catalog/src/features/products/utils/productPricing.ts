export interface ResolvedProductPricing {
  readonly hasPromo: boolean;
  readonly displayPrice: number;
  readonly originalPrice?: number;
  readonly discountPercent: number;
  readonly installmentValue: number;
}

/**
 * Computes effective selling price, promotional discount percentage, and 10x installment value.
 */
export function resolveProductPricing(
  price: number,
  promoPrice?: number | null
): ResolvedProductPricing {
  const numericPrice = Number(price) || 0;
  const numericPromo = Number(promoPrice);
  const hasPromo = numericPromo > 0 && numericPromo < numericPrice;
  const displayPrice = hasPromo ? numericPromo : numericPrice;
  const originalPrice = hasPromo ? numericPrice : undefined;
  const discountPercent =
    originalPrice && originalPrice > displayPrice
      ? Math.floor(((originalPrice - displayPrice) / originalPrice) * 100)
      : 0;

  return {
    hasPromo,
    displayPrice,
    originalPrice,
    discountPercent,
    installmentValue: displayPrice / 10,
  };
}
