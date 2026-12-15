'use client';

import { useRouter } from 'next/navigation';
import { Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parseProductVariationAttributes } from '../../../../../shared-utils/productVariationAttributes';

interface ProductVariationOption {
  id: string;
  status?: string | null;
  attributes?: unknown;
}

interface ProductVariantSelectorProps {
  product: { slug: string; variations?: ProductVariationOption[] | null } | null | undefined;
  activeVariation?: ProductVariationOption | null;
  activeVarId: string | null;
}

function getVariationColorLabel(variation: ProductVariationOption) {
  const color = parseProductVariationAttributes(variation.attributes).find(
    ({ name }) => ['cor', 'color'].includes(name.toLowerCase())
  )?.value;

  return (typeof color === 'string' && color.trim()) || 'Cor não informada';
}

export function ProductVariantSelector({
  product,
  activeVariation,
  activeVarId,
}: ProductVariantSelectorProps) {
  const router = useRouter();
  const variations = product?.variations?.filter((variation) => variation.status !== 'hidden');

  if (!product || !variations?.length) {
    return null;
  }

  return (
    <div className="pt-3 space-y-2 border-t border-gray-200/60">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-bold text-gray-600 uppercase tracking-wide flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Opções Disponíveis
        </span>
        <span className="text-sm font-extrabold text-primary min-h-[20px]">
          {activeVariation ? getVariationColorLabel(activeVariation) : 'Padrão'}
        </span>
      </div>
      <div role="group" aria-label="Opções disponíveis" className="flex flex-wrap gap-2">
        {variations.map((variation) => {
          const isSelected = activeVarId === variation.id;

          return (
            <button
              key={variation.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                router.push(`/produto/${product.slug}?var=${variation.id}`, { scroll: false });
              }}
              className={cn(
                'min-h-11 max-w-full break-words rounded-xl border-2 px-3 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2',
                isSelected
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-primary'
              )}
            >
              {getVariationColorLabel(variation)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
