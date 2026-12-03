import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Product from '../../../../types/product.type';
import {
  buildProductChannelsReadinessSummary,
  type ChannelRequirementCheck,
} from '../../../../../../../shared-utils/productChannelsReadinessRules';
import {
  getProductCategoryIds,
  type CatalogCharacteristicGroup,
  type CatalogCharacteristicRequirement,
} from '../../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { fetchTechnicalFieldDefinitions } from '../../services/technicalFieldService';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';

interface ProductChannelsReadinessModalProps {
  readonly isOpen: boolean;
  readonly formData: Partial<Product>;
  readonly isService: boolean;
  readonly isStockistOnly?: boolean;
  readonly onClose: () => void;
  readonly onSelectField: (fieldKey: string) => void;
}

const RequirementListItem: React.FC<{
  readonly item: ChannelRequirementCheck;
  readonly accent: 'erp' | 'catalog';
  readonly onSelect: (fieldKey: string) => void;
}> = ({ item, accent, onSelect }) => {
  const readyColor =
    accent === 'erp'
      ? 'text-blue-600 dark:text-blue-400'
      : 'text-emerald-600 dark:text-emerald-400';

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item.fieldKey)}
        className="w-full flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer group/item"
      >
        <div className="flex items-center gap-2 min-w-0">
          <i
            className={`bi shrink-0 ${
              item.ready
                ? `bi-check-circle-fill ${readyColor}`
                : accent === 'erp'
                  ? 'bi-x-circle-fill text-amber-500'
                  : 'bi-x-circle-fill text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span
            className={`text-xs font-bold truncate ${
              item.ready
                ? accent === 'erp'
                  ? 'text-blue-800 dark:text-blue-300'
                  : 'text-emerald-800 dark:text-emerald-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {item.label}
          </span>
        </div>
        <i
          className="bi bi-arrow-right-short shrink-0 text-slate-400 group-hover/item:translate-x-0.5 transition-transform"
          aria-hidden="true"
        />
      </button>
    </li>
  );
};

export const ProductChannelsReadinessModal: React.FC<ProductChannelsReadinessModalProps> = ({
  isOpen,
  formData,
  isService,
  isStockistOnly = false,
  onClose,
  onSelectField,
}) => {
  const [requirementsState, setRequirementsState] = useState<{
    categoryKey: string;
    status: 'idle' | 'loading' | 'ready' | 'error';
    requirements: CatalogCharacteristicRequirement[];
    groups: CatalogCharacteristicGroup[];
  }>({
    categoryKey: '',
    status: 'idle',
    requirements: [],
    groups: [],
  });

  const categoryIds = getProductCategoryIds(formData);
  const categoryKey = categoryIds.slice().sort().join('|');

  useEffect(() => {
    if (!isOpen || isStockistOnly || !categoryKey) return;
    let cancelled = false;
    const targetCategoryIds = categoryKey.split('|').filter(Boolean);
    setRequirementsState((prev) =>
      prev.categoryKey === categoryKey && prev.status === 'ready'
        ? prev
        : { categoryKey, status: 'loading', requirements: [], groups: [] }
    );
    void (async () => {
      try {
        const [requirements, groupData] = await Promise.all([
          withTimeout(
            fetchTechnicalFieldDefinitions('product-form', {
              categoryIds: targetCategoryIds,
              forceRefresh: false,
              requireCategoryLinks: true,
              includeOptionValues: false,
            }),
            15000,
            null,
            'produto:requisitos-canais-form'
          ),
          withTimeout(
            fetchCharacteristicGroups(),
            15000,
            null,
            'produto:grupos-canais-form'
          ),
        ]);
        if (!cancelled) {
          setRequirementsState({
            categoryKey,
            status: requirements && groupData ? 'ready' : 'error',
            requirements: requirements || [],
            groups: groupData?.groups || [],
          });
        }
      } catch {
        if (!cancelled) {
          setRequirementsState({
            categoryKey,
            status: 'error',
            requirements: [],
            groups: [],
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isStockistOnly, categoryKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasLoadedCategoryReqs =
    Boolean(categoryKey) &&
    requirementsState.categoryKey === categoryKey &&
    requirementsState.status === 'ready';

  const summary = buildProductChannelsReadinessSummary(formData, {
    isService,
    isStockistOnly,
    categoryRequirements: hasLoadedCategoryReqs ? requirementsState.requirements : [],
    characteristicGroups: hasLoadedCategoryReqs ? requirementsState.groups : [],
    categoryRequirementsVerified: !categoryKey || requirementsState.status !== 'error',
  });

  const handleSelectItem = (fieldKey: string) => {
    onSelectField(fieldKey);
    onClose();
  };

  const erpReadyVariationsCount = summary.variations.filter((v) => v.erpReady).length;
  const catalogReadyVariationsCount = summary.variations.filter((v) => v.catalogReady).length;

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
          {summary.isMultiVariation ? (
            <>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 flex flex-wrap items-center gap-2">
                {summary.showErpChannel && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
                    ERP: {erpReadyVariationsCount}/{summary.variations.length} prontas
                  </span>
                )}
                {summary.showCatalogChannel && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                    Catálogo: {catalogReadyVariationsCount}/{summary.variations.length} prontas
                  </span>
                )}
                {requirementsState.status === 'loading' && (
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    Validando requisitos da categoria...
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {summary.variations.map((variation) => (
                  <section
                    key={variation.key}
                    aria-label={`Requisitos dos canais para ${variation.label}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/30 p-3.5 space-y-3 shadow-sm"
                  >
                    <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                      <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 break-words">
                        {variation.label}
                      </h4>
                      {variation.sku && (
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          SKU: {variation.sku}
                        </p>
                      )}
                    </div>

                    {summary.showErpChannel && (
                      <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
                            ERP Interno
                          </span>
                          <span
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                              variation.erpReady
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                                : 'bg-amber-400 text-[#3b1900]'
                            }`}
                          >
                            {variation.erpReady ? 'Pronto' : 'Pendente'}
                          </span>
                        </div>
                        <ul className="space-y-0.5">
                          {variation.erpItems.map((item) => (
                            <RequirementListItem
                              key={item.id}
                              item={item}
                              accent="erp"
                              onSelect={handleSelectItem}
                            />
                          ))}
                        </ul>
                      </div>
                    )}

                    {summary.showCatalogChannel && (
                      <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
                            Catálogo Digital
                          </span>
                          <span
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                              variation.catalogReady
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {variation.catalogReady ? 'Pronto' : 'Pendente'}
                          </span>
                        </div>
                        <ul className="space-y-0.5">
                          {variation.catalogItems.map((item) => (
                            <RequirementListItem
                              key={item.id}
                              item={item}
                              accent="catalog"
                              onSelect={handleSelectItem}
                            />
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </>
          ) : (
            <div
              className={`grid grid-cols-1 ${
                summary.showErpChannel && summary.showCatalogChannel ? 'md:grid-cols-2' : ''
              } gap-4`}
            >
              {summary.showErpChannel && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/30 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700 pb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      ERP Interno
                    </span>
                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                        summary.erpReady
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                          : 'bg-amber-400 text-[#3b1900]'
                      }`}
                    >
                      {summary.erpStatusLabel}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {summary.erpItems.map((item) => (
                      <RequirementListItem
                        key={item.id}
                        item={item}
                        accent="erp"
                        onSelect={handleSelectItem}
                      />
                    ))}
                  </ul>
                </section>
              )}

              {summary.showCatalogChannel && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/30 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700 pb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Catálogo Digital
                    </span>
                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                        formData.status === 'published' || summary.catalogReady
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {summary.catalogStatusLabel}
                    </span>
                  </div>
                  {requirementsState.status === 'loading' && (
                    <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                      Validando requisitos obrigatórios da categoria...
                    </p>
                  )}
                  <ul className="space-y-1">
                    {summary.catalogItems.map((item) => (
                      <RequirementListItem
                        key={item.id}
                        item={item}
                        accent="catalog"
                        onSelect={handleSelectItem}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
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
