import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseRateioInputValue, type RateioMode } from './ReceiptRateioField';
import { ReceiptSubmissionFooter } from './ReceiptSubmissionFooter';
import { styles } from './newGoodsReceiptModal.styles';
import {
  mobileReceiptFormSchema,
  receiptDraftFormSchema,
} from '../../../../../../shared-utils/receiptFormSchemas';
import { useZodForm } from '../../../../hooks/useZodForm';
import { getLocalDateString } from '../../../../utils/orderUtils';
import { InventoryProductSearchModal } from '../../inventory/components/InventoryProductSearchModal';
import { useMobilePurchaseAttachments } from '../../purchases/hooks/useMobilePurchaseAttachments';
import { PurchaseSupplierPickerModal } from '../../purchases/modals/purchase-form/PurchaseSupplierPickerModal';
import { TransactionDatePickerModal } from '../../../finance/components/transaction-date/TransactionDatePickerModal';
import type { Invoice } from '../../types/stock.types';
import { ReceiptSourceOptions, ReceiptSourcePicker } from './ReceiptSourcePicker';
import { ReceiptHeader } from './ReceiptHeader';
import type { MobileReceiptItem, ReceiptOrigin } from '../utils/receiptSource';
import { NewGoodsReceiptFormBody } from './NewGoodsReceiptFormBody';
import {
  useNewGoodsReceiptSourcesAndDraft,
  type GoodsReceiptSupplierOption,
} from './useNewGoodsReceiptSourcesAndDraft';
import { useReceiptSupplierSearchState } from './new-goods-receipt/useReceiptSupplierSearchState';
import { useReceiptItemsRateioState } from './new-goods-receipt/useReceiptItemsRateioState';
import { useReceiptSubmissionWorkflow } from './new-goods-receipt/useReceiptSubmissionWorkflow';

interface Props {
  visible: boolean;
  isDarkMode: boolean;
  initialInvoice?: Invoice | null;
  receiptToResume?: any | null;
  receiptToEdit?: any | null;
  onClose: () => void;
  onSaved: () => void;
  onManageInUseInvoice: (fiscalKey: string) => void | Promise<void>;
}

/** Modal orchestrating stock goods receipt creation, draft resuming, and editing. */
export const NewGoodsReceiptModal: React.FC<Props> = ({
  visible,
  isDarkMode,
  initialInvoice = null,
  receiptToResume = null,
  receiptToEdit = null,
  onClose,
  onSaved,
  onManageInUseInvoice,
}) => {
  const isEditingReceipt = receiptToEdit?.status === 'received';
  const existingReceipt = receiptToEdit || receiptToResume;
  const insets = useSafeAreaInsets();
  const colors = {
    bg: isDarkMode ? '#0f172a' : '#f8fafc',
    surface: isDarkMode ? '#1e293b' : '#ffffff',
    border: isDarkMode ? '#334155' : '#e2e8f0',
    text: isDarkMode ? '#f8fafc' : '#0f172a',
    muted: isDarkMode ? '#94a3b8' : '#64748b',
  };

  const {
    attachments,
    setAttachments,
    isUploading: isUploadingAttachments,
    addAttachments,
    removeAttachment,
  } = useMobilePurchaseAttachments({ storageFolder: 'receipts', recordLabel: 'recebimento' });

  const [suppliers, setSuppliers] = useState<GoodsReceiptSupplierOption[]>([]);
  const [suppliersLoaded, setSuppliersLoaded] = useState(false);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [showSupplierLockTooltip, setShowSupplierLockTooltip] = useState(false);
  const [supplierLoadError, setSupplierLoadError] = useState('');
  const [stage, setStage] = useState<'source' | 'invoice' | 'purchase' | 'form'>('source');
  const [origin, setOrigin] = useState<ReceiptOrigin>({ kind: 'manual', items: [] });
  const [receiptDate, setReceiptDate] = useState(getLocalDateString(new Date()));
  const defaultReceiptDateRef = useRef(receiptDate);
  const [receiptDatePickerOpen, setReceiptDatePickerOpen] = useState(false);
  const [observation, setObservation] = useState('');
  const [items, setItems] = useState<MobileReceiptItem[]>([]);
  const [nonFiscalFreightMode, setNonFiscalFreightMode] = useState<RateioMode>('percent');
  const [nonFiscalFreightInput, setNonFiscalFreightInput] = useState('0');
  const [nonFiscalOtherExpensesMode, setNonFiscalOtherExpensesMode] = useState<RateioMode>('percent');
  const [nonFiscalOtherExpensesInput, setNonFiscalOtherExpensesInput] = useState('0');
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resumeSourceLoading, setResumeSourceLoading] = useState(false);
  const [resumeSourceError, setResumeSourceError] = useState('');

  const savingRef = useRef(false);
  const receiptIdRef = useRef('');
  const receiptIndexRef = useRef<number | undefined>(undefined);
  const activeDraftWriteRef = useRef<Promise<unknown>>(Promise.resolve());
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftSavedRef = useRef(false);
  const draftErrorShownRef = useRef(false);
  const persistDraftRef = useRef<(force?: boolean) => Promise<boolean>>(async () => true);
  const supplierLoadRequestRef = useRef(0);

  const nonFiscalFreightValue = parseRateioInputValue(nonFiscalFreightInput);
  const nonFiscalOtherExpensesValue = parseRateioInputValue(nonFiscalOtherExpensesInput);
  const isInvoiceLinkedReceipt = origin.kind === 'invoice' || Boolean(origin.fiscalKey);

  const itemsState = useReceiptItemsRateioState({
    items,
    setItems,
    supplierId,
    isInvoiceLinkedReceipt,
    nonFiscalFreightMode,
    nonFiscalFreightValue,
    nonFiscalOtherExpensesMode,
    nonFiscalOtherExpensesValue,
  });

  const formValues = {
    supplierId,
    receiptDate,
    items: itemsState.processedItems,
    totalValue: itemsState.totalValue,
    fiscalKey: origin.fiscalKey || '',
    ipiPercent: origin.ipiPercent || 0,
    freightPercent: origin.freightPercent || 0,
    invoiceNumber: origin.invoiceNumber || '',
    invoiceDate: origin.invoiceDate || '',
    attachments,
    observations: observation.trim() ? [observation.trim()] : [],
    nonFiscalDiscountMode: 'percent' as const,
    nonFiscalDiscountValue: 0,
    nonFiscalFreightMode,
    nonFiscalFreightValue,
    nonFiscalOtherExpensesMode,
    nonFiscalOtherExpensesValue,
    fiscalIpi: origin.fiscalIpi || 0,
    fiscalFreight: origin.fiscalFreight || 0,
    fiscalDiscount: origin.fiscalDiscount || 0,
    fiscalOtherExpenses: origin.fiscalOtherExpenses || 0,
  };
  const { validateAndRun } = useZodForm(mobileReceiptFormSchema, formValues);
  const { enqueueAndRun: validateDraft } = useZodForm(receiptDraftFormSchema, formValues);

  const selectedSupplier = suppliers.find((supplier) => supplier.id === supplierId);
  const supplierSelected = Boolean(supplierId);
  const supplierLocked = !isEditingReceipt && origin.kind === 'manual' && supplierSelected && items.length > 0;
  const hasIncompleteItems = items.some((item) => !item.productId?.trim());
  const isExistingDraft = receiptToResume?.is_draft === true || receiptToResume?.status === 'draft';
  const hasDraftProgress = !isEditingReceipt && Boolean(
    isExistingDraft || draftSavedRef.current || supplierId || items.length ||
      receiptDate !== defaultReceiptDateRef.current || attachments.length > 0 || observation.trim() ||
      nonFiscalFreightValue > 0 || nonFiscalOtherExpensesValue > 0 || origin.purchaseId ||
      origin.fiscalKey || origin.invoiceNumber || origin.invoiceDate
  );

  useEffect(() => {
    if (!supplierLocked) setShowSupplierLockTooltip(false);
  }, [supplierLocked]);

  const { openSupplierPicker, applyOrigin, selectPurchase, loadInvoiceOrigin, selectInvoice } =
    useNewGoodsReceiptSourcesAndDraft({
      visible, stage, setStage, initialInvoice, receiptToResume, receiptToEdit, isEditingReceipt,
      hasDraftProgress, resumeSourceLoading, setResumeSourceLoading, resumeSourceError, setResumeSourceError,
      origin, setOrigin, supplierId, setSupplierId, suppliers, setSuppliers, suppliersLoaded, setSuppliersLoaded,
      loadingSuppliers, setLoadingSuppliers, setSupplierSearch, setSupplierPickerOpen, setSupplierLoadError,
      selectedSupplier, receiptDate, setReceiptDate, setReceiptDatePickerOpen, observation, setObservation,
      items, setItems, attachments, setAttachments, nonFiscalFreightMode, setNonFiscalFreightMode,
      nonFiscalFreightValue, setNonFiscalFreightInput, nonFiscalOtherExpensesMode, setNonFiscalOtherExpensesMode,
      nonFiscalOtherExpensesValue, setNonFiscalOtherExpensesInput, setProductPickerOpen, saving, formValues,
      validateDraft, defaultReceiptDateRef, savingRef, receiptIdRef, receiptIndexRef, activeDraftWriteRef,
      draftTimerRef, draftSavedRef, draftErrorShownRef, persistDraftRef, supplierLoadRequestRef,
    });

  const supplierSearchState = useReceiptSupplierSearchState({
    supplierPickerOpen,
    supplierSearch,
    supplierId,
    isEditingReceipt,
    setSuppliers,
    setItems,
    setOrigin,
    setSupplierId,
    setSupplierPickerOpen,
  });

  const submission = useReceiptSubmissionWorkflow({
    stage, setStage, saving, setSaving, resumeSourceLoading, resumeSourceError, isEditingReceipt,
    receiptToEdit, receiptToResume, existingReceipt, hasDraftProgress, isInvoiceLinkedReceipt, origin,
    selectedSupplier, formValues, validateAndRun, loadInvoiceOrigin, savingRef, receiptIdRef,
    receiptIndexRef, activeDraftWriteRef, draftTimerRef, draftSavedRef, persistDraftRef, onSaved, onClose,
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={submission.safeClose}>
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 24 : 0), paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 0) }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ReceiptHeader
          stage={stage} isExistingReceipt={Boolean(existingReceipt)} originKind={origin.kind}
          originInvoiceNumber={origin.invoiceNumber} existingInvoiceNumber={existingReceipt?.invoice_number}
          saving={saving} onBackToSources={submission.backToSources} onRequestClose={submission.safeClose}
        />
        {stage === 'source' ? (
          <ReceiptSourceOptions colors={colors} onSelect={(source) => (source === 'manual' ? applyOrigin({ kind: 'manual', items: [] }) : setStage(source))} />
        ) : stage === 'invoice' || stage === 'purchase' ? (
          <ReceiptSourcePicker kind={stage} isDarkMode={isDarkMode} colors={colors} onSelectInvoice={selectInvoice} onSelectPurchase={selectPurchase} onManageInUseInvoice={onManageInUseInvoice} />
        ) : (
          <>
            <NewGoodsReceiptFormBody
              colors={colors} isDarkMode={isDarkMode} saving={saving} resumeSourceLoading={resumeSourceLoading} resumeSourceError={resumeSourceError}
              isInvoiceLinkedReceipt={isInvoiceLinkedReceipt} isEditingReceipt={isEditingReceipt} origin={origin}
              selectedSupplierName={selectedSupplier?.name} supplierId={supplierId} supplierSelected={supplierSelected} supplierLocked={supplierLocked}
              showSupplierLockTooltip={showSupplierLockTooltip} supplierLoadError={supplierLoadError} loadingSuppliers={loadingSuppliers}
              itemsCount={items.length} formattedReceiptDate={receiptDate.split('-').reverse().join('/')} attachments={attachments}
              isUploadingAttachments={isUploadingAttachments} nonFiscalFreightMode={nonFiscalFreightMode} nonFiscalFreightInput={nonFiscalFreightInput}
              nonFiscalOtherExpensesMode={nonFiscalOtherExpensesMode} nonFiscalOtherExpensesInput={nonFiscalOtherExpensesInput}
              rateioBaseTotal={itemsState.rateioBaseTotal} processedItems={itemsState.processedItems} observation={observation} totalValue={itemsState.totalValue}
              onSupplierPress={() => {
                if (supplierLocked) setShowSupplierLockTooltip((current) => !current);
                else if ((isEditingReceipt && !origin.fiscalKey) || (!isEditingReceipt && origin.kind === 'manual')) void openSupplierPicker();
              }}
              onOpenDatePicker={() => setReceiptDatePickerOpen(true)} onAddAttachments={() => void addAttachments()} onRemoveAttachment={removeAttachment}
              onFreightModeChange={setNonFiscalFreightMode} onFreightInputChange={setNonFiscalFreightInput}
              onOtherExpensesModeChange={setNonFiscalOtherExpensesMode} onOtherExpensesInputChange={setNonFiscalOtherExpensesInput}
              onOpenProductPicker={() => setProductPickerOpen(true)} onUpdateItem={itemsState.updateItem} onRemoveItem={itemsState.removeItem}
              onObservationChange={setObservation}
            />
            <ReceiptSubmissionFooter
              colors={colors} saving={saving} resumeSourceLoading={resumeSourceLoading} resumeSourceError={resumeSourceError}
              hasIncompleteItems={hasIncompleteItems} isEditingReceipt={isEditingReceipt} onCancel={submission.safeClose}
              onConfirm={() => void submission.handleConfirm()}
            />
          </>
        )}
      </KeyboardAvoidingView>
      <PurchaseSupplierPickerModal
        visible={supplierPickerOpen} onClose={() => setSupplierPickerOpen(false)} supplierSearch={supplierSearch} setSupplierSearch={setSupplierSearch}
        filteredSuppliers={supplierSearchState.filteredSuppliers} loading={supplierSearchState.receiptSupplierPickerLoading}
        errorMessage={supplierSearchState.receiptSupplierError} offlineResults={supplierSearchState.receiptSupplierResultsOffline}
        hasMore={supplierSearchState.receiptSupplierHasMore} loadingMore={supplierSearchState.receiptSupplierPickerLoadingMore}
        onLoadMore={() => void supplierSearchState.loadMoreReceiptSupplierResults()} preserveResultsOnError
        onRetry={supplierSearchState.handleRetrySupplierSearch} onSelectSupplier={supplierSearchState.handleSelectSupplier} colors={colors}
      />
      <InventoryProductSearchModal
        isDarkMode={isDarkMode} visible={productPickerOpen} subtitle="Selecione a variação recebida" supplierId={supplierId || undefined}
        searchProvider={itemsState.searchReceiptProducts} onClose={() => setProductPickerOpen(false)} onSelect={itemsState.addProduct}
      />
      <TransactionDatePickerModal visible={receiptDatePickerOpen} selectedDate={receiptDate} isDarkMode={isDarkMode} onClose={() => setReceiptDatePickerOpen(false)} onSelect={setReceiptDate} />
    </Modal>
  );
};
