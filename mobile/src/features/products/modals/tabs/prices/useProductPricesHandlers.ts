import { useCallback } from 'react';
import {
  calculateProductDiscountFromFixed,
  calculateProductDiscountFromPercent,
  calculateProductDiscountFromPromoPrice,
} from '../../../../../../../shared-utils/productDiscountFields';
import { parseLocalizedNumber as parsePrice } from '../../../domain/productNumbers';
import { resolveMobileProductFinalPurchasePrice } from '../../../domain/productPurchasePrice';

export const optionalNumber = (value: unknown): number | null =>
  value === null || value === undefined || String(value).trim() === ''
    ? null
    : parsePrice(value);

const syncInheritedVariationPrices = (
  form: any,
  unitPrice: number,
  promoPrice: number | undefined
) => ({
  ...form,
  variations: (form.variations || []).map((variation: any) => ({
    ...variation,
    ...(variation.syncUnitPrice !== false ? { price: unitPrice } : {}),
    ...(variation.syncPromoPrice !== false ? { promoPrice: promoPrice ?? '' } : {}),
  })),
});

export function useProductPricesHandlers(params: {
  unitPrice: unknown;
  setFormData: (fn: (prev: any) => any) => void;
  onUnitPriceValidationCleared?: () => void;
  onCostPriceValidationCleared?: () => void;
}) {
  const {
    unitPrice,
    setFormData,
    onUnitPriceValidationCleared,
    onCostPriceValidationCleared,
  } = params;

  const handlePromoChange = useCallback(
    (promoValue: number | null) => {
      setFormData((prev) => {
        const promo = promoValue ?? 0;
        const orig = parsePrice(prev.unitPrice);
        const discount = calculateProductDiscountFromPromoPrice(orig, promo);
        const next: any = {
          ...prev,
          promoPrice: discount.promoPrice ?? '',
          discountFixed: optionalNumber(discount.discountFixed) ?? '',
          discountPercent: optionalNumber(discount.discountPercent) ?? '',
        };
        return syncInheritedVariationPrices(next, orig, promo > 0 ? promo : undefined);
      });
    },
    [setFormData]
  );

  const handleUnitPriceChange = useCallback(
    (price: number | null) => {
      setFormData((prev) => {
        const orig = price ?? 0;
        const next: any = { ...prev, unitPrice: price ?? '' };
        if (orig <= 0) {
          next.promoPrice = '';
          next.discountFixed = '';
          next.discountPercent = '';
        } else if (optionalNumber(prev.discountPercent) !== null) {
          const percent = optionalNumber(prev.discountPercent) ?? 0;
          const discount = calculateProductDiscountFromPercent(orig, percent);
          next.discountFixed = optionalNumber(discount.discountFixed) ?? '';
          next.promoPrice = discount.promoPrice ?? '';
        } else {
          const previousPromo = parsePrice(prev.promoPrice);
          const discount = calculateProductDiscountFromPromoPrice(orig, previousPromo);
          next.promoPrice = discount.promoPrice ?? '';
          next.discountFixed = optionalNumber(discount.discountFixed) ?? '';
          next.discountPercent = optionalNumber(discount.discountPercent) ?? '';
        }
        return syncInheritedVariationPrices(
          next,
          orig,
          parsePrice(next.promoPrice) > 0 ? parsePrice(next.promoPrice) : undefined
        );
      });
    },
    [setFormData]
  );

  const handleUnitPriceBlur = useCallback(() => {
    if (parsePrice(unitPrice) > 0) onUnitPriceValidationCleared?.();
  }, [unitPrice, onUnitPriceValidationCleared]);

  const handleInboundCostPriceChange = useCallback(
    (value: number | null) => {
      setFormData((prev) => ({
        ...prev,
        costPrice: value ?? '',
        finalPurchasePrice: resolveMobileProductFinalPurchasePrice({ costPrice: value ?? '' }),
      }));
      onCostPriceValidationCleared?.();
    },
    [onCostPriceValidationCleared, setFormData]
  );

  const handleDiscountPercentChange = useCallback(
    (percent: number | null) => {
      setFormData((prev) => {
        const orig = parsePrice(prev.unitPrice);
        const pct = percent ?? 0;
        const discount = calculateProductDiscountFromPercent(orig, pct);
        const next: any = {
          ...prev,
          discountPercent: percent ?? '',
          discountFixed: optionalNumber(discount.discountFixed) ?? '',
          promoPrice: discount.promoPrice ?? '',
        };
        return syncInheritedVariationPrices(
          next,
          orig,
          parsePrice(next.promoPrice) > 0 ? parsePrice(next.promoPrice) : undefined
        );
      });
    },
    [setFormData]
  );

  const handleDiscountFixedChange = useCallback(
    (fixed: number | null) => {
      setFormData((prev) => {
        const orig = parsePrice(prev.unitPrice);
        const discount = calculateProductDiscountFromFixed(orig, fixed ?? 0);
        const next: any = {
          ...prev,
          discountFixed: fixed ?? '',
          discountPercent: optionalNumber(discount.discountPercent) ?? '',
          promoPrice: discount.promoPrice ?? '',
        };
        return syncInheritedVariationPrices(
          next,
          orig,
          parsePrice(next.promoPrice) > 0 ? parsePrice(next.promoPrice) : undefined
        );
      });
    },
    [setFormData]
  );

  return {
    handlePromoChange,
    handleUnitPriceChange,
    handleUnitPriceBlur,
    handleInboundCostPriceChange,
    handleDiscountPercentChange,
    handleDiscountFixedChange,
  };
}
