import type React from 'react';
import { createPortal } from 'react-dom';
import Product from '../../../../types/product.type';
import { buildProductChannelsReadinessSummary } from '../../../../../../../shared-utils/productChannelsReadinessRules';
import { ProductChannelsReadinessSections } from './channels/ProductChannelsReadinessSections';
import { useErpChannelsRequirements } from './channels/useErpChannelsRequirements';

interface ProductChannelsReadinessModalProps {
  readonly isOpen: boolean;
  readonly formData: Partial<Product>;
  readonly isService: boolean;
  readonly isStockistOnly?: boolean;
  readonly onClose: () => void;
  readonly onSelectField: (fieldKey: string) => void;
}

/** Unified ERP + Digital Catalog channels readiness modal with per-variation breakdown. */
export const ProductChannelsReadinessModal: React.FC<ProductChannelsReadinessModalProps> = ({
  isOpen,
  formData,
  isService,
  isStockistOnly = false,
  onClose,
  onSelectField,
}) => {
  const reqs = useErpChannelsRequirements(isOpen, isStockistOnly, formData, onClose);

  if (!isOpen) return null;

  const summary = buildProductChannelsReadinessSummary(formData, {
    isService,
    isStockistOnly,
    categoryRequirements: reqs.requirements,
    characteristicGroups: reqs.groups,
    categoryRequirementsVerified: reqs.categoryRequirementsVerified,
  });

  const handleSelectItem = (fieldKey: string) => {
    onSelectField(fieldKey);
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[1000015] flex items-stretch md:items-center justify-center p-0 md:p-4 lg:p-6 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-channels-readiness-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar modal de canais"
        className="absolute inset-0 bg-transparent cursor-default"
      />
      <div
        className={`relative bg-white dark:bg-slate-900 border-0 md:border border-slate-100 dark:border-slate-800 rounded-none md:rounded-3xl p-4 sm:p-5 md:p-6 shadow-2xl w-full h-dvh max-h-dvh md:h-auto md:max-h-[90dvh] ${
          summary.isMultiVariation ? 'md:max-w-3xl lg:max-w-5xl' : 'md:max-w-2xl'
        } flex flex-col overflow-hidden text-left`}
      >
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
          <div className="min-w-0">
            <h3
              id="product-channels-readiness-modal-title"
              className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider"
            >
              Canais do Produto
            </h3>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
              {summary.isMultiVariation
                ? 'Requisitos por variação para ativar no ERP Interno e publicar no Catálogo Digital. Clique em qualquer item para ir ao campo.'
                : 'Requisitos para ativação no ERP Interno e publicação no Catálogo Digital. Clique em qualquer item para ir ao campo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de canais"
            className="w-9 h-9 shrink-0 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <i className="bi bi-x-lg text-sm" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-4">
          <ProductChannelsReadinessSections
            summary={summary}
            productStatus={formData.status}
            requirementsStatus={reqs.requirementsStatus}
            onSelectItem={handleSelectItem}
          />
        </div>

        <div className="shrink-0 pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
