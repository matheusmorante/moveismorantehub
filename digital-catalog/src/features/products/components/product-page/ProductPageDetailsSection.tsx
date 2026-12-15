'use client';

import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ProductSpecifications } from '../../sections/ProductSpecifications';

interface ProductPageDetailsSectionProps {
  product: any;
  displayDescription: string;
  displayWidth: any;
  displayDepth: any;
  displayHeight: any;
  displayThickness: any;
  technicalSpecs: any[];
}

/**
 * Displays opportunity notices, product description, dimensions, and technical specifications.
 */
export function ProductPageDetailsSection({
  product,
  displayDescription,
  displayWidth,
  displayDepth,
  displayHeight,
  displayThickness,
  technicalSpecs,
}: ProductPageDetailsSectionProps) {
  const hasMeasurementsOrSpecs =
    technicalSpecs.length > 0 ||
    Boolean(displayWidth || displayDepth || displayHeight || displayThickness);

  return (
    <div className="mt-10 lg:mt-16 space-y-8 border-t pt-8">
      {product?.opportunities?.observations && (
        <div className="bg-amber-50 border-2 border-dashed border-amber-300 rounded-2xl p-5 text-amber-900 shadow-sm space-y-1">
          <div className="flex items-center gap-2 text-amber-800 font-extrabold text-sm uppercase tracking-wider">
            <span className="text-base">⚠</span>
            <span>Aviso Importante ({product.opportunities.name})</span>
          </div>
          <p className="text-xs font-bold leading-relaxed whitespace-pre-line">
            {product.opportunities.observations}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className={cn('space-y-3', hasMeasurementsOrSpecs ? 'lg:col-span-7' : 'lg:col-span-12')}>
          <div className="flex items-center gap-2 text-primary font-bold text-sm uppercase tracking-widest border-b pb-2">
            <Info className="h-4 w-4" />
            <h2>Descrição do Produto</h2>
          </div>
          <p className="text-gray-600 leading-relaxed whitespace-pre-line text-sm">
            {displayDescription}
          </p>
        </div>

        <ProductSpecifications
          displayWidth={displayWidth}
          displayDepth={displayDepth}
          displayHeight={displayHeight}
          displayThickness={displayThickness}
          product={product}
          technicalSpecs={technicalSpecs}
        />
      </div>
    </div>
  );
}
