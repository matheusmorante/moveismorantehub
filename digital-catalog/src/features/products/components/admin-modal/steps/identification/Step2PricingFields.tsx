'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import type { ProductFormData } from '../../types';
import {
  calculateFromDiscountFixed,
  calculateFromDiscountPercent,
  calculateFromPriceChange,
  calculateFromPromoPrice,
} from '../../utils/priceCalculations';

interface Step2PricingFieldsProps {
  price: string;
  promoPrice: string;
  discountPercent: string;
  setDiscountPercent: React.Dispatch<React.SetStateAction<string>>;
  discountFixed: string;
  setDiscountFixed: React.Dispatch<React.SetStateAction<string>>;
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
  opportunityField: React.ReactNode;
}

/**
 * Coordinates product pricing, percentage/fixed discounts, promotional price, and opportunity row.
 */
export function Step2PricingFields({
  price,
  promoPrice,
  discountPercent,
  setDiscountPercent,
  discountFixed,
  setDiscountFixed,
  setFormData,
  opportunityField,
}: Step2PricingFieldsProps) {
  const applyCalculation = (
    result: { discountPercent: string; discountFixed: string; promoPrice: string },
    nextPrice?: string
  ) => {
    setDiscountPercent(result.discountPercent);
    setDiscountFixed(result.discountFixed);
    setFormData((prev) => ({
      ...prev,
      ...(nextPrice !== undefined ? { price: nextPrice } : {}),
      promo_price: result.promoPrice,
    }));
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="text-sm font-bold text-gray-700">
            Preço Original (R$) <span className="text-red-500">*</span>
          </label>
          <Input
            type="number"
            step="0.01"
            placeholder="0,00"
            value={price}
            onChange={(event) => {
              const nextPrice = event.target.value;
              applyCalculation(
                calculateFromPriceChange(nextPrice, discountPercent, promoPrice),
                nextPrice
              );
            }}
            className="h-12 font-bold"
            required
          />
        </div>

        {opportunityField}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
        <div className="space-y-2">
          <label className="text-sm font-bold text-gray-700">Desconto (%)</label>
          <div className="relative">
            <Input
              type="number"
              placeholder="0"
              value={discountPercent}
              onChange={(event) =>
                applyCalculation(calculateFromDiscountPercent(price, event.target.value))
              }
              className="h-12 font-bold pr-9"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400 pointer-events-none">
              %
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-gray-700">Desconto (R$)</label>
          <div className="relative">
            <Input
              type="number"
              step="0.01"
              placeholder="0,00"
              value={discountFixed}
              onChange={(event) =>
                applyCalculation(calculateFromDiscountFixed(price, event.target.value))
              }
              className="h-12 font-bold pr-9"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400 pointer-events-none">
              R$
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-sm font-bold text-gray-700">Preço Promocional</label>
            {(promoPrice || discountPercent || discountFixed) && (
              <button
                type="button"
                onClick={() => applyCalculation({ discountPercent: '', discountFixed: '', promoPrice: '' })}
                className="text-[10px] font-bold text-red-500 hover:underline"
              >
                Limpar Promoção
              </button>
            )}
          </div>
          <div className="relative">
            <Input
              type="number"
              step="0.01"
              placeholder="Sem desconto"
              value={promoPrice}
              onChange={(event) =>
                applyCalculation(calculateFromPromoPrice(price, event.target.value))
              }
              className="h-12 border-green-200 bg-green-50/30 font-bold pr-9"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-green-600 pointer-events-none">
              R$
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
