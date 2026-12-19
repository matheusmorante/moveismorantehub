import React from 'react';
import Item from '../../../types/items.type';
import Product, { Variation } from '../../../types/product.type';
import { calcItemTotalValue } from '../../../utils/sales/calculations';
import UnitInput from './UnitInput';
import CurrencyInput from '../../../../components/inputs/CurrencyInput';
import CurrencyDisplay from '../../../../components/display/CurrencyDisplay';
import { getSettings } from '@/pages/utils/settingsService';
import { BodyRowViewProps } from './BodyRowMobile';
import DiscountInput from './DiscountInput';
import { BodyRowDesktopCollapsed } from './BodyRowDesktopCollapsed';
import { HandlingSelect } from './HandlingSelect';
import { AssemblyResponsibleSelect } from './AssemblyResponsibleSelect';
import { BodyRowDesktopCompactFooterRow } from './BodyRowDesktopCompactFooterRow';
import { BodyRowDesktopDescriptionCell } from './BodyRowDesktopDescriptionCell';

export const BodyRowDesktop: React.FC<BodyRowViewProps> = ({
  item,
  idx,
  displayNumber = String(idx + 1),
  isCompositionComponent = false,
  deliveryMethod,
  settings: propSettings,
  isBudget,
  useItemEditorModal,
  isReturn,
  hideHandling,
  shouldHideHandling,
  highlightAsTemporary,
  isExpanded = true,
  compactDesktop = false,
  autoFocusDescription = false,
  onDescriptionBlur,
  pricing,
  onChange,
  onDelete,
  onToggleExpand,
  onToggleDiscountType,
  onSelectProduct,
  handleStockOriginChange,
  handleHandlingChange,
  isService,
  shouldShowStockOrigin,
  isLinkedProduct,
  showTemporaryProductLabel,
  itemHasError,
  error,
  handlingError,
  assemblyResponsibleRequired,
  assemblyResponsibleError,
  stockOriginError,
}) => {
  const {
    tempUnitPrice,
    setTempUnitPrice,
    commitUnitPrice,
    tempDiscountValue,
    setTempDiscountValue,
    commitDiscountValue,
    tempDiscountPercent,
    setTempDiscountPercent,
    commitDiscountPercent,
    tempSubtotal,
    setTempSubtotal,
    commitSubtotal,
    tempObservation,
    setTempObservation,
    commitObservation,
  } = pricing;

  const settings = propSettings || getSettings();
  const handlingOptions =
    (deliveryMethod === 'pickup'
      ? settings.pickupHandlingOptions
      : settings.deliveryHandlingOptions) || [];
  const handlingControl = !item.isComboItem ? (
    <div className="relative group/hsel">
      <HandlingSelect
        options={handlingOptions}
        value={item.handlingType}
        error={handlingError}
        className={`w-full appearance-none border-b-2 bg-transparent px-2 py-1 text-[11px] font-bold outline-none transition-colors dark:bg-slate-900 ${
          handlingError
            ? 'border-red-500 focus:border-red-500'
            : 'border-slate-200 focus:border-blue-600 dark:border-slate-800 dark:focus:border-blue-500'
        }`}
        onChange={handleHandlingChange}
      />
      {assemblyResponsibleRequired && (
        <div className="mt-2">
          <AssemblyResponsibleSelect
            value={item.assemblyResponsible}
            error={assemblyResponsibleError}
            selectClassName={`w-full appearance-none border-b-2 bg-transparent px-2 py-1 text-[10px] font-bold outline-none transition-colors dark:text-slate-300 ${
              assemblyResponsibleError
                ? 'border-red-500 focus:border-red-500'
                : 'border-slate-200 focus:border-blue-600 dark:border-slate-800 dark:focus:border-blue-500'
            }`}
            onChange={(value) => onChange(idx, 'assemblyResponsible', value)}
          />
        </div>
      )}
    </div>
  ) : null;
  const collapseButton = onToggleExpand && !(isBudget && !isCompositionComponent) ? (
    <button
      type="button"
      onClick={onToggleExpand}
      aria-label={isBudget && !isCompositionComponent ? `Fechar edição do item ${displayNumber}` : `Recolher item ${displayNumber}`}
      aria-expanded={true}
      title={isBudget && !isCompositionComponent ? 'Fechar edição' : 'Recolher item'}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
    >
      <i className="bi bi-chevron-up text-[10px]" aria-hidden="true" />
    </button>
  ) : null;

  if (!isExpanded && !isCompositionComponent) {
    return (
      <BodyRowDesktopCollapsed
        item={item}
        displayNumber={displayNumber}
        isBudget={isBudget}
        useItemEditorModal={useItemEditorModal}
        isService={isService}
        isLinkedProduct={isLinkedProduct}
        showTemporaryProductLabel={showTemporaryProductLabel}
        itemHasError={itemHasError}
        highlightAsTemporary={highlightAsTemporary}
        hideHandling={hideHandling}
        compactDesktop={compactDesktop}
        onToggleExpand={onToggleExpand}
        onDelete={onDelete}
      />
    );
  }

  if (isCompositionComponent && !isExpanded) {
    return (
      <tr className="border-b border-slate-100 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/40">
        <td colSpan={compactDesktop ? 8 : hideHandling ? 8 : 9} className="px-3 py-1.5">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={false}
            className="flex w-full items-center justify-between gap-4 rounded-lg px-2 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span className="flex min-w-0 items-center gap-2">
              <i className="bi bi-chevron-right text-[10px] text-slate-400" />
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                #{displayNumber}
              </span>
              <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                <i className="bi bi-box-seam mr-1 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                {item.description}
              </span>
              <span className="shrink-0 text-[10px] text-slate-400">{item.quantity} un</span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                <CurrencyDisplay value={calcItemTotalValue(item)} />
              </span>
              {itemHasError && <i aria-label="Pendência no componente" className="bi bi-exclamation-circle-fill text-red-500" />}
              <i className="bi bi-pencil-square text-xs text-blue-500" />
            </span>
          </button>
        </td>
      </tr>
    );
  }

  return (
    <>
    <tr
      className={`group transition-colors font-sans ${compactDesktop && !item.isComboItem ? 'border-b-0' : 'border-b border-slate-100 dark:border-slate-800 last:border-0'} ${
        highlightAsTemporary
          ? 'bg-amber-50/50 dark:bg-amber-950/20 ring-2 ring-inset ring-amber-400/50'
          : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
      }`}
    >
      <BodyRowDesktopDescriptionCell
        item={item}
        idx={idx}
        displayNumber={displayNumber}
        isService={Boolean(isService)}
        isCompositionComponent={isCompositionComponent}
        isReturn={Boolean(isReturn)}
        compactDesktop={compactDesktop}
        autoFocusDescription={autoFocusDescription}
        shouldShowStockOrigin={shouldShowStockOrigin}
        isLinkedProduct={isLinkedProduct}
        showTemporaryProductLabel={showTemporaryProductLabel}
        error={error}
        stockOriginError={stockOriginError}
        tempObservation={tempObservation}
        collapseButton={collapseButton}
        onDescriptionBlur={onDescriptionBlur}
        onChange={onChange}
        onSelectProduct={onSelectProduct}
        onToggleExpand={onToggleExpand}
        onObservationChange={setTempObservation}
        onObservationBlur={commitObservation}
        handleStockOriginChange={handleStockOriginChange}
      />
      {!compactDesktop && !shouldHideHandling && (
        <td className="px-2 py-1.5 w-[140px]">
          {handlingControl}
        </td>
      )}
      {!compactDesktop && isService && !hideHandling && !isBudget && !isReturn && (
        <td className="px-2 py-1.5 w-[140px] text-center text-xs text-slate-300 dark:text-slate-700">
          -
        </td>
      )}
      <td className="px-2 py-1.5 w-[105px] align-bottom">
        <UnitInput
          value={item.quantity}
          onChange={(value: number) => onChange(idx, 'quantity', value)}
          disabled={item.isComboItem || isCompositionComponent}
        />
      </td>
      <td className="px-2 py-1.5 w-[110px] align-bottom">
        {!item.isComboItem ? (
          <CurrencyInput
            value={tempUnitPrice}
            onChange={(val: number) => setTempUnitPrice(val)}
            onBlur={commitUnitPrice}
          />
        ) : (
          <div className="text-right text-xs font-bold text-slate-400">-</div>
        )}
      </td>
      <td colSpan={2} className="w-[150px] px-2 py-1.5 align-bottom">
        {!item.isComboItem ? (
          <DiscountInput
            discountType={item.discountType}
            fixedValue={tempDiscountValue}
            percentageValue={tempDiscountPercent}
            unitPrice={item.unitPrice}
            onFixedValueChange={setTempDiscountValue}
            onPercentageValueChange={setTempDiscountPercent}
            onFixedBlur={commitDiscountValue}
            onPercentageBlur={commitDiscountPercent}
            onToggleType={onToggleDiscountType}
          />
        ) : (
          <div className="text-right text-xs font-bold text-slate-400">-</div>
        )}
      </td>
      <td className="px-2 py-1.5 w-[110px] align-bottom">
        {!item.isComboItem ? (
          <CurrencyInput
            value={tempSubtotal}
            max={item.unitPrice || undefined}
            onChange={(val: number) => setTempSubtotal(val)}
            onBlur={commitSubtotal}
          />
        ) : (
          <div className="text-right text-xs font-bold text-slate-400">-</div>
        )}
      </td>
      <td className="px-2 py-1.5 w-[105px] text-right align-bottom">
        <div className="relative -top-2.5 whitespace-nowrap text-xs font-bold text-slate-700 dark:text-slate-200">
          <CurrencyDisplay value={calcItemTotalValue(item)} />
        </div>
      </td>
      <td rowSpan={compactDesktop && !item.isComboItem ? 2 : undefined} className="px-2 py-1.5 w-[50px] text-center align-middle">
        {!isBudget && !item.isComboItem && !isCompositionComponent && (
          <button
            type="button"
            onClick={onDelete}
            className={`mx-auto flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition-all hover:bg-red-50 hover:text-red-500 dark:text-slate-600 dark:hover:bg-red-900/20 dark:hover:text-red-400 ${compactDesktop ? '' : 'opacity-0 group-hover:opacity-100'}`}
            title="Excluir item"
          >
            <i className="bi bi-trash text-xs" />
          </button>
        )}
      </td>
    </tr>
    {compactDesktop && !item.isComboItem && (
      <BodyRowDesktopCompactFooterRow
        item={item}
        displayNumber={displayNumber}
        isService={isService}
        isCompositionComponent={isCompositionComponent}
        shouldHideHandling={shouldHideHandling}
        shouldShowStockOrigin={shouldShowStockOrigin}
        isLinkedProduct={isLinkedProduct}
        highlightAsTemporary={highlightAsTemporary}
        itemHasError={itemHasError}
        handlingOptions={handlingOptions}
        handlingError={handlingError}
        stockOriginError={stockOriginError}
        tempObservation={tempObservation}
        onObservationChange={setTempObservation}
        onObservationBlur={commitObservation}
        onHandlingChange={handleHandlingChange}
        onStockOriginChange={handleStockOriginChange}
      />
    )}
    </>
  );
};
