import React from 'react';
import type Item from '../../../types/items.type';
import type Product from '../../../types/product.type';
import type { Variation } from '../../../types/product.type';
import ProductAutocomplete from '../../../../components/selectors/ProductAutocomplete';
import TemporaryProductWarning from './TemporaryProductWarning';
import { STOCK_ORIGIN_PRODUCT_KINDS } from './stockOriginProductKinds';
import { StockOriginSelect } from './StockOriginSelect';

interface BodyRowDesktopDescriptionCellProps {
  item: Item;
  idx: number;
  displayNumber: string;
  isService: boolean;
  isCompositionComponent: boolean;
  isReturn: boolean;
  compactDesktop: boolean;
  autoFocusDescription: boolean;
  shouldShowStockOrigin: boolean;
  isLinkedProduct: boolean;
  showTemporaryProductLabel: boolean;
  error?: string | boolean;
  stockOriginError?: string | boolean;
  tempObservation: string;
  collapseButton: React.ReactNode;
  onDescriptionBlur?: () => void;
  onChange: (idx: number, key: keyof Item, value: string | number) => void;
  onSelectProduct: (index: number, product: Product, variation?: Variation) => void;
  onToggleExpand?: () => void;
  onObservationChange: (value: string) => void;
  onObservationBlur: () => void;
  handleStockOriginChange: (value: string) => void;
}

export const BodyRowDesktopDescriptionCell: React.FC<BodyRowDesktopDescriptionCellProps> = ({
  item,
  idx,
  displayNumber,
  isService,
  isCompositionComponent,
  isReturn,
  compactDesktop,
  autoFocusDescription,
  shouldShowStockOrigin,
  isLinkedProduct,
  showTemporaryProductLabel,
  error,
  stockOriginError,
  tempObservation,
  collapseButton,
  onDescriptionBlur,
  onChange,
  onSelectProduct,
  onToggleExpand,
  onObservationChange,
  onObservationBlur,
  handleStockOriginChange,
}) => (
  <td className="px-3 py-1.5 relative group/desc">
    {isService ? (
      <div className="flex min-w-0 items-start gap-2">
        {collapseButton}
        <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          <i className="bi bi-tools" aria-hidden="true" />
          #{displayNumber}
        </span>
        <div className="min-w-0 flex-1">
          <input
            type="text"
            aria-label="Descrição do serviço"
            autoFocus={autoFocusDescription}
            value={item.description}
            onChange={(event) => onChange(idx, 'description', event.target.value)}
            onBlur={onDescriptionBlur}
            placeholder="Descrição do serviço..."
            className={`w-full border-x-0 border-t-0 border-b-2 rounded-none bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-b-blue-500 dark:bg-slate-800 dark:text-slate-200 ${error ? 'border-b-red-500 dark:border-b-red-500 focus:border-b-red-500 dark:focus:border-b-red-500' : 'border-b-slate-200 dark:border-b-slate-700'}`}
          />
          {!compactDesktop && (
            <div className="mt-1 flex items-center gap-2">
              <input
                type="text"
                value={tempObservation}
                onChange={(e) => onObservationChange(e.target.value)}
                onBlur={onObservationBlur}
                placeholder="Observação..."
                className="w-full bg-slate-50/60 dark:bg-slate-800/40 border-x-0 border-t-0 border-b-2 border-b-slate-200/80 dark:border-b-slate-700/80 focus:border-b-blue-500 px-2 py-0.5 rounded-none text-[11px] font-medium text-slate-700 dark:text-slate-200 outline-none transition-all placeholder:text-slate-400"
              />
            </div>
          )}
        </div>
      </div>
    ) : isCompositionComponent ? (
      <div>
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <i className="bi bi-box-seam mr-1" aria-hidden="true" />
            #{displayNumber}
          </span>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
              {item.description}
            </span>
            <span className="text-[9px] font-medium text-slate-400">
              Produto fixo na composição
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded="true"
            aria-label={`Recolher componente ${displayNumber}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <i className="bi bi-chevron-up text-[10px]" />
          </button>
        </div>
        {!compactDesktop && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {shouldShowStockOrigin && (
              <>
                <StockOriginSelect
                  value={item.condition}
                  isLinkedProduct={isLinkedProduct}
                  error={stockOriginError}
                  ariaLabel="Origem do estoque (obrigatória)"
                  selectClassName={`${isLinkedProduct ? 'w-[130px]' : 'w-[110px]'} shrink-0 bg-slate-50/60 dark:bg-slate-800/40 border-x-0 border-t-0 border-b-2 px-2 py-0.5 rounded-none text-[10px] font-bold text-slate-700 dark:text-slate-200 outline-none transition-all ${
                    stockOriginError
                      ? 'border-b-red-500 focus:border-b-red-500'
                      : 'border-b-slate-200/80 dark:border-b-slate-700/80 focus:border-b-blue-500'
                  } ${isLinkedProduct ? 'cursor-not-allowed opacity-60 !bg-slate-100 !pr-8 dark:!bg-slate-800' : ''}`}
                  onChange={handleStockOriginChange}
                />
                <span className="text-[10px] font-black text-red-500" aria-hidden="true">
                  *
                </span>
              </>
            )}
            <input
              type="text"
              value={tempObservation}
              onChange={(event) => onObservationChange(event.target.value)}
              onBlur={onObservationBlur}
              placeholder="Observação..."
              aria-label={`Observação do componente ${displayNumber}`}
              className="w-full bg-slate-50/60 dark:bg-slate-800/40 border-x-0 border-t-0 border-b-2 border-b-slate-200/80 dark:border-b-slate-700/80 focus:border-b-blue-500 px-2 py-0.5 rounded-none text-[11px] font-medium text-slate-700 dark:text-slate-200 outline-none transition-all placeholder:text-slate-400"
            />
          </div>
        )}
        {!compactDesktop && stockOriginError && (
          <span className="mt-1 block text-[10px] text-red-600 dark:text-red-400">
            {stockOriginError}
          </span>
        )}
      </div>
    ) : !item.isComboItem ? (
      <>
        <div className="mb-0.5 flex items-center gap-1">
          {collapseButton}
          <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <i className="bi bi-box-seam mr-1" aria-hidden="true" />
            #{displayNumber}
          </span>
        </div>
        <ProductAutocomplete
          value={item.description}
          title={item.description}
          onChange={(val) => onChange(idx, 'description', val)}
          onSelect={(p, v) => onSelectProduct(idx, p, v)}
          autoFocus={autoFocusDescription}
          onBlur={onDescriptionBlur}
          productsOnly
          includeCompositions={!isReturn}
          includeTrashEligibility={false}
          compactSalesOrderProjection
          allowedProductKinds={STOCK_ORIGIN_PRODUCT_KINDS[item.condition ?? '']}
          includeDeactivated
          placeholder="Busque ou descreva o produto... (mínimo de 3 caracteres para buscar)"
          isTemporary={showTemporaryProductLabel}
          inputEndAdornment={showTemporaryProductLabel ? <TemporaryProductWarning /> : undefined}
          isSelected={isLinkedProduct}
          className={`font-bold text-ellipsis ${error ? 'border-red-500 focus:border-red-500 dark:border-red-500 dark:focus:border-red-500' : ''}`}
        />
        {!compactDesktop && (
          <div className="mt-1 flex items-center gap-2">
            {shouldShowStockOrigin && (
              <>
                <StockOriginSelect
                  value={item.condition}
                  isLinkedProduct={isLinkedProduct}
                  error={stockOriginError}
                  ariaLabel="Origem do estoque (obrigatória)"
                  selectClassName={`${isLinkedProduct ? 'w-[130px]' : 'w-[110px]'} shrink-0 bg-slate-50/60 dark:bg-slate-800/40 border-x-0 border-t-0 border-b-2 px-2 py-0.5 rounded-none text-[10px] font-bold text-slate-700 dark:text-slate-200 outline-none transition-all ${
                    stockOriginError
                      ? 'border-b-red-500 focus:border-b-red-500'
                      : 'border-b-slate-200/80 dark:border-b-slate-700/80 focus:border-b-blue-500'
                  } ${isLinkedProduct ? 'cursor-not-allowed opacity-60 !bg-slate-100 !pr-8 dark:!bg-slate-800' : ''}`}
                  onChange={handleStockOriginChange}
                />
                <span className="text-[10px] font-black text-red-500" aria-hidden="true">
                  *
                </span>
              </>
            )}
            <input
              type="text"
              value={tempObservation}
              onChange={(e) => onObservationChange(e.target.value)}
              onBlur={onObservationBlur}
              placeholder="Observação (ex: salvados, peça do mostruário com avaria)..."
              className="min-w-[140px] flex-1 bg-slate-50/60 dark:bg-slate-800/40 border-x-0 border-t-0 border-b-2 border-b-slate-200/80 dark:border-b-slate-700/80 focus:border-b-blue-500 px-2 py-0.5 rounded-none text-[11px] font-medium text-slate-700 dark:text-slate-200 outline-none transition-all placeholder:text-slate-400"
            />
          </div>
        )}
        {!compactDesktop && stockOriginError && (
          <span className="mt-1 block text-[10px] text-red-600 dark:text-red-400">
            {stockOriginError}
          </span>
        )}
      </>
    ) : (
      <div className="flex items-center gap-2 pl-3">
        {collapseButton}
        <i className="bi bi-arrow-return-right text-slate-300" />
        <span className="text-xs italic text-slate-500 dark:text-slate-400">
          {item.description}
        </span>
      </div>
    )}
    {error && (
      <div className="absolute left-4 -top-8 hidden group-hover/desc:flex items-center px-2 py-1 bg-red-500 text-white text-[10px] font-bold rounded shadow-lg z-50 whitespace-nowrap font-sans">
        {error}
        <div className="absolute -bottom-1 left-4 w-2 h-2 bg-red-500 rotate-45" />
      </div>
    )}
  </td>
);
