import React from 'react';
import Product from '../../../../../types/product.type';
import {
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariationKey,
  isSaveResultVariationCatalogPublished,
  isSaveResultVariationErpActive,
  resolveSaveResultVariationLabel,
  resolveSaveResultVariationPrice,
  type SaveResultVariationLike,
} from '../../../../../../../../shared-utils/productSaveResultRules';
import type {
  CatalogCharacteristicGroup,
  CatalogCharacteristicRequirement,
} from '../../../../../../../../shared-utils/catalogPublication/types';
import type { ProductErpChecks } from './ProductSaveResultModal';

interface ProductSaveResultVariationCardsProps {
  readonly product: Product;
  readonly variations: readonly SaveResultVariationLike[];
  readonly checksErp: ProductErpChecks;
  readonly isNonConventional: boolean;
  readonly canPublishToCatalog: boolean;
  readonly catalogReadinessStatus: 'checking' | 'ready' | 'error';
  readonly catalogRequirements: readonly CatalogCharacteristicRequirement[];
  readonly characteristicGroups: readonly CatalogCharacteristicGroup[];
  readonly updatingActionKey: string | null;
  readonly finishing: boolean;
  readonly channelUncertain: boolean;
  readonly onToggleVariationErp: (variationKey: string, currentActive: boolean) => void;
  readonly onToggleVariationCatalog: (variationKey: string, currentPublished: boolean) => void;
}

const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);

/**
 * Renderiza cards individuais de ativação no ERP e publicação no Catálogo Digital
 * para produtos e composições com 2 ou mais variações.
 */
export const ProductSaveResultVariationCards: React.FC<ProductSaveResultVariationCardsProps> = ({
  product,
  variations,
  checksErp,
  isNonConventional,
  canPublishToCatalog,
  catalogReadinessStatus,
  catalogRequirements,
  characteristicGroups,
  updatingActionKey,
  finishing,
  channelUncertain,
  onToggleVariationErp,
  onToggleVariationCatalog,
}) => {
  const isBusy = finishing || Boolean(updatingActionKey);
  const categoryRequirementsVerified = catalogReadinessStatus === 'ready';
  const erpActiveCount = variations.filter((variation) =>
    isSaveResultVariationErpActive(product, variation)
  ).length;
  const catalogPublishedCount = variations.filter((variation) =>
    isSaveResultVariationCatalogPublished(variation)
  ).length;

  const missingErpFields = [
    checksErp.origin === false ? 'Origem' : null,
    checksErp.description === false ? 'Nome' : null,
    checksErp.unitPrice === false ? 'Preço' : null,
    checksErp.categories === false ? 'Categoria' : null,
    checksErp.supplier === false ? 'Fornecedor' : null,
  ].filter((item): item is string => Boolean(item));

  return (
    <div className="space-y-4 text-left mb-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/40 p-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
          <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
            ERP: {erpActiveCount}/{variations.length} ativas
          </span>
          {canPublishToCatalog && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              Catálogo: {catalogPublishedCount}/{variations.length} publicadas
            </span>
          )}
        </div>
        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          {missingErpFields.length > 0
            ? `Pendências globais ERP: ${missingErpFields.join(', ')}`
            : isNonConventional
              ? 'Origem Salvados/Usados: controle individual do ERP bloqueado.'
              : 'Configure o status de cada variação nos cards abaixo.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {variations.map((variation, index) => {
          const variationKey = getSaveResultVariationKey(variation, index);
          const label = resolveSaveResultVariationLabel(product, variation, index);
          const price = resolveSaveResultVariationPrice(product, variation);
          const isErpActive = isSaveResultVariationErpActive(product, variation);
          const isCatalogPublished = isSaveResultVariationCatalogPublished(variation);
          const erpActionKey = `erp:${variationKey}`;
          const catalogActionKey = `catalog:${variationKey}`;
          const isUpdatingErp = updatingActionKey === erpActionKey;
          const isUpdatingCatalog = updatingActionKey === catalogActionKey;

          const readiness = canPublishToCatalog
            ? evaluateSaveResultVariationCatalogReadiness(product, variation, catalogRequirements, {
                characteristicGroups,
                categoryRequirementsVerified,
              })
            : { isValid: false, missingItems: [] as string[] };

          const visibleMissing = readiness.missingItems.slice(0, 3);
          const extraMissingCount = Math.max(0, readiness.missingItems.length - visibleMissing.length);

          return (
            <section
              key={variationKey}
              aria-label={`Controles da variação ${label}`}
              className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/30 p-4 shadow-sm flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 break-words">
                    {label}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                    {variation.sku ? `SKU: ${variation.sku} • ` : ''}
                    {formatCurrency(price)}
                  </p>
                </div>
                {product.isCombo && (
                  <span className="shrink-0 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
                    Composto
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {/* Canal ERP Interno */}
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <i className="bi bi-building text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      ERP Interno
                    </span>
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                        isNonConventional
                          ? 'bg-amber-400 text-[#3b1900]'
                          : isErpActive
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isNonConventional
                        ? 'Salvados/Usados'
                        : isErpActive
                          ? 'Ativo'
                          : 'Desativado'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isNonConventional || isBusy || channelUncertain}
                    onClick={() => onToggleVariationErp(variationKey, isErpActive)}
                    aria-label={
                      isNonConventional
                        ? `Ativar no ERP (${label}): Desativado para produtos com origem Salvados ou Usados`
                        : `${isErpActive ? 'Desativar no ERP' : 'Ativar no ERP'} - ${label}`
                    }
                    className={`w-full py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                      isNonConventional
                        ? 'bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        : isErpActive
                          ? 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50 dark:bg-slate-800 dark:text-rose-300 dark:border-rose-900/60'
                          : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                    }`}
                  >
                    {isUpdatingErp && (
                      <i className="bi bi-arrow-repeat animate-spin text-xs" aria-hidden="true" />
                    )}
                    <span>
                      {isNonConventional
                        ? 'Indisponível para esta origem'
                        : isErpActive
                          ? 'Desativar no ERP'
                          : 'Ativar no ERP'}
                    </span>
                  </button>
                </div>

                {/* Canal Catálogo Digital */}
                {canPublishToCatalog && (
                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <i className="bi bi-bag-check text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        Catálogo Digital
                      </span>
                      <span
                        className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                          isCatalogPublished
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isCatalogPublished ? 'Publicado' : 'Oculto'}
                      </span>
                    </div>

                    {catalogReadinessStatus === 'checking' && !isCatalogPublished && (
                      <p className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        Verificando requisitos obrigatórios desta variação...
                      </p>
                    )}

                    {catalogReadinessStatus !== 'checking' && !isCatalogPublished && !readiness.isValid && (
                      <div className="rounded-lg bg-amber-400/90 text-[#3b1900] px-2.5 py-1.5 text-[10px] font-bold space-y-0.5">
                        <p className="uppercase tracking-wide font-black">
                          Pendências para publicar:
                        </p>
                        {visibleMissing.map((item) => (
                          <p key={item}>• {item}</p>
                        ))}
                        {extraMissingCount > 0 && (
                          <p>+ {extraMissingCount} pendência(s)</p>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={
                        isBusy ||
                        channelUncertain ||
                        (!isCatalogPublished &&
                          (catalogReadinessStatus === 'checking' || !readiness.isValid))
                      }
                      onClick={() => onToggleVariationCatalog(variationKey, isCatalogPublished)}
                      aria-label={`${
                        isCatalogPublished ? 'Ocultar do Catálogo' : 'Publicar no Catálogo'
                      } - ${label}`}
                      className={`w-full py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                        isCatalogPublished
                          ? 'bg-white text-amber-800 border border-amber-300 hover:bg-amber-50 dark:bg-slate-800 dark:text-amber-300 dark:border-amber-800/60'
                          : readiness.isValid
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {isUpdatingCatalog && (
                        <i className="bi bi-arrow-repeat animate-spin text-xs" aria-hidden="true" />
                      )}
                      <span>
                        {isCatalogPublished ? 'Ocultar do Catálogo' : 'Publicar no Catálogo'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default ProductSaveResultVariationCards;
