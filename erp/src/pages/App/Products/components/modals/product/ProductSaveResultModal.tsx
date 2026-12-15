import React from 'react';
import Product from '../../../../../types/product.type';
import { isMultiVariationSaveResultProduct } from '../../../../../../../../shared-utils/productSaveResultRules';
import { ProductSaveResultChannels } from './ProductSaveResultChannels';
import { ProductSaveResultVariationCards } from './ProductSaveResultVariationCards';
import { useProductSaveResultActions } from './useProductSaveResultActions';

export interface ProductErpChecks {
  readonly origin?: boolean;
  readonly description?: boolean;
  readonly unitPrice?: boolean;
  readonly categories?: boolean;
  readonly supplier?: boolean;
}

export interface ProductEcomChecks {
  readonly marketplaceTitle?: boolean;
  readonly description?: boolean;
  readonly dimensions?: boolean;
  readonly categories?: boolean;
  readonly images?: boolean;
  readonly categoryCharacteristics?: boolean;
}

export interface ProductSaveResult {
  readonly erpLegible: boolean;
  readonly ecomLegible: boolean;
  readonly checksErp: ProductErpChecks;
  readonly checksEcom: ProductEcomChecks;
  readonly product: Product;
}

export interface ProductSaveResultModalProps {
  readonly saveResult: ProductSaveResult | null;
  readonly onCloseModal: () => void;
  readonly onSuccess?: (newProduct: Product) => void | boolean | Promise<void | boolean>;
  readonly onCloseForm: () => void;
  readonly setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  readonly canPublishToCatalog?: boolean;
}

/**
 * Modal exibido após o salvamento de um produto, detalhando prontidão para ERP e Catálogo Digital.
 */
export const ProductSaveResultModal: React.FC<ProductSaveResultModalProps> = ({
  saveResult,
  onCloseModal,
  onSuccess,
  onCloseForm,
  setFormData,
  canPublishToCatalog = true,
}) => {
  const {
    currentProduct,
    usableVariations,
    isNonConventional,
    currentCatalogReadiness,
    catalogCheck,
    updatingActionKey,
    finishing,
    finishError,
    channelUncertain,
    handleToggleErp,
    handleToggleCatalog,
    handleToggleVariationErp,
    handleToggleVariationCatalog,
    handleFinish,
  } = useProductSaveResultActions({
    saveResult,
    canPublishToCatalog,
    onCloseModal,
    onSuccess,
    onCloseForm,
    setFormData,
  });

  if (!saveResult || !currentProduct) return null;

  const isMultiVariation = isMultiVariationSaveResultProduct(currentProduct);
  const isERPActive = !isNonConventional && currentProduct.active !== false;
  const isCatalogPublished = currentProduct.status === 'published';
  const updatingErp = updatingActionKey === 'erp' || Boolean(updatingActionKey?.startsWith('erp:'));
  const updatingEcom = updatingActionKey === 'catalog' || Boolean(updatingActionKey?.startsWith('catalog:'));
  const canPublishNow = Boolean(catalogCheck?.isLegible);

  return (
    <div
      className="fixed inset-0 z-[1000020] flex items-stretch md:items-center justify-center p-0 md:p-4 lg:p-6 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-save-result-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-transparent cursor-default"
        onClick={onCloseModal}
        disabled={finishing || updatingErp || updatingEcom}
        aria-label="Fechar modal"
      />
      <div
        className={`relative bg-white dark:bg-slate-900 border-0 md:border border-slate-100 dark:border-slate-800 rounded-none md:rounded-3xl p-4 sm:p-5 md:p-6 shadow-2xl w-full h-dvh max-h-dvh md:h-auto md:max-h-[90dvh] ${
          isMultiVariation ? 'md:max-w-3xl lg:max-w-5xl' : 'md:max-w-xl'
        } flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 text-center`}
      >
        <button
          type="button"
          onClick={onCloseModal}
          disabled={finishing || updatingErp || updatingEcom}
          aria-label="Fechar resumo do cadastro"
          className="md:hidden absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-50"
        >
          <i className="bi bi-x-lg text-sm" aria-hidden="true" />
        </button>

        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
          <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-3">
            <i className="bi bi-check-circle-fill text-2xl" aria-hidden="true" />
          </div>

          <h3
            id="product-save-result-modal-title"
            className="text-lg font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider"
          >
            Produto Cadastrado com Sucesso!
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1 mb-5">
            {isMultiVariation
              ? canPublishToCatalog
                ? 'Ajuste a ativação no ERP e a publicação no Catálogo por variação:'
                : 'Ajuste a ativação no ERP para cada variação:'
              : canPublishToCatalog
                ? 'Confira os requisitos de cada canal e ajuste o status de ativação:'
                : 'Confira os requisitos do ERP e ajuste o status de ativação:'}
          </p>

          {isMultiVariation ? (
            <ProductSaveResultVariationCards
              product={currentProduct}
              variations={usableVariations}
              checksErp={saveResult.checksErp}
              isNonConventional={isNonConventional}
              canPublishToCatalog={canPublishToCatalog}
              catalogReadinessStatus={currentCatalogReadiness.status}
              catalogRequirements={currentCatalogReadiness.requirements || []}
              characteristicGroups={currentCatalogReadiness.characteristicGroups || []}
              updatingActionKey={updatingActionKey}
              finishing={finishing}
              channelUncertain={channelUncertain}
              onToggleVariationErp={handleToggleVariationErp}
              onToggleVariationCatalog={handleToggleVariationCatalog}
            />
          ) : (
            <ProductSaveResultChannels
              saveResult={saveResult}
              isNonConventional={isNonConventional}
              isERPActive={isERPActive}
              isCatalogPublished={isCatalogPublished}
              catalogReadinessStatus={currentCatalogReadiness.status}
              catalogCheck={catalogCheck}
              canPublishToCatalog={canPublishToCatalog}
              canPublishNow={canPublishNow}
              finishing={finishing}
              updatingErp={updatingErp}
              updatingEcom={updatingEcom}
              channelUncertain={channelUncertain}
              onToggleErp={handleToggleErp}
              onToggleCatalog={handleToggleCatalog}
            />
          )}
        </div>

        <div className="shrink-0 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800">
          {finishError && <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">{finishError}</p>}
          {(finishing || updatingErp || updatingEcom) && (
            <p role="status" className="mb-3 text-sm text-blue-700 dark:text-blue-300">
              <i className="bi bi-arrow-repeat animate-spin mr-2" aria-hidden="true" />
              {finishing ? 'Concluindo as etapas após o cadastro...' : 'Salvando a ativação do produto...'}
            </p>
          )}
          <button
            type="button"
            onClick={handleFinish}
            disabled={finishing || channelUncertain || updatingErp || updatingEcom}
            className="w-full py-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-black uppercase tracking-widest shadow-lg transition-all"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductSaveResultModal;
