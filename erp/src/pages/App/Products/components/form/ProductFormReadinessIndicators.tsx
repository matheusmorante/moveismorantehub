import React, { useState } from 'react';
import Product from '../../../../types/product.type';
import { buildProductChannelsReadinessSummary } from '../../../../../../../shared-utils/productChannelsReadinessRules';
import { ProductChannelsReadinessModal } from './ProductChannelsReadinessModal';

interface ProductFormReadinessIndicatorsProps {
  readonly formData: Partial<Product>;
  readonly ecomStatus: { isLegible: boolean; checks: Record<string, boolean> };
  readonly isService: boolean;
  readonly isStockistOnly?: boolean;
  readonly navigateToRequirementField: (fieldKey: string) => void;
}

export const ProductFormReadinessIndicators: React.FC<ProductFormReadinessIndicatorsProps> = ({
  formData,
  isService,
  isStockistOnly = false,
  navigateToRequirementField,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const summary = buildProductChannelsReadinessSummary(formData, {
    isService,
    isStockistOnly,
  });

  if (!summary.showErpChannel && !summary.showCatalogChannel) {
    return null;
  }

  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        aria-label="Canais: abrir requisitos do ERP e Catálogo Digital"
        aria-expanded={isModalOpen}
        className={`flex items-center gap-1.5 h-7 px-3 rounded-full text-[10px] font-black uppercase tracking-wider border transition-colors cursor-pointer ${
          summary.allChannelsReady
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50'
            : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800/50'
        }`}
      >
        <i className="bi bi-layers text-xs" aria-hidden="true" />
        <span>Canais</span>
      </button>

      <ProductChannelsReadinessModal
        isOpen={isModalOpen}
        formData={formData}
        isService={isService}
        isStockistOnly={isStockistOnly}
        onClose={() => setIsModalOpen(false)}
        onSelectField={navigateToRequirementField}
      />
    </div>
  );
};
