import { useZodForm } from '../../../hooks/useZodForm';
import { createMobileProductFormSchema } from '../../../../../shared-utils/mobileProductFormSchema';
import { type MobileProductSaveAcknowledgement } from '../../../../../shared-utils/mobileProductSaveAcknowledgement';
import type React from 'react';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from './productFormScreen.styles';
import { useProductFormPermissions } from '../hooks/useProductFormPermissions';
import { useMobileProductJevClassification } from '../hooks/useMobileProductJevClassification';
import { buildProductChannelsReadinessSummary } from '../../../../../shared-utils/productChannelsReadinessRules';
import { ProductFormReadinessChecklist } from './ProductFormReadinessChecklist';
import { ProductFormHeader } from './ProductFormHeader';
import { ProductFormTabNavigation } from './ProductFormTabNavigation';
import { ProductFormStepFooter } from './ProductFormStepFooter';
import { ProductFormTabContent } from './ProductFormTabContent';
import { useProductFormValidationFeedback } from './useProductFormValidationFeedback';
import { useProductFormSwipeNavigation } from './useProductFormSwipeNavigation';
import { useMobileProductDraftAutoSave } from './form/useMobileProductDraftAutoSave';
import { useMobileProductSubmitFlow } from './useMobileProductSubmitFlow';
import { useMobileProductFormInitialization } from './form/useMobileProductFormInitialization';
import { useMobileProductFormTabs } from './form/useMobileProductFormTabs';
import { type TabId } from './productFormTabs';

interface Props {
  visible: boolean;
  product?: any | null;
  initialData?: Record<string, any>;
  showInboundCostPrice?: boolean;
  inboundVariationCostPrice?: number;
  enableDraftAutoSave?: boolean;
  dark: boolean;
  onClose: () => void;
  onSave: (data: any) => Promise<string | void>;
  onFinalized?: (result: { productId: string; payload: any }) => void | Promise<void>;
  onAutoSave?: (data: any) => Promise<MobileProductSaveAcknowledgement>;
}

/** Fullscreen mobile product creation and edition form. */
export const ProductFormScreen: React.FC<Props> = ({
  visible,
  product,
  initialData,
  showInboundCostPrice = false,
  inboundVariationCostPrice,
  enableDraftAutoSave = true,
  dark,
  onClose,
  onSave,
  onFinalized,
  onAutoSave,
}) => {
  const {
    isStockistOnly,
    canConfigureProductTaxes,
    canManageCategories,
    hideCatalogPublicationStatus,
  } = useProductFormPermissions();
  const [activeTab, setActiveTab] = useState<TabId>('geral');
  const [channelsModalOpen, setChannelsModalOpen] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [autoSaveError, setAutoSaveError] = useState('');
  const insets = useSafeAreaInsets();

  const validationFeedback = useProductFormValidationFeedback({ setActiveTab, setAutoSaveError });
  const init = useMobileProductFormInitialization({
    visible,
    product,
    initialData,
    setActiveTab,
    resetFieldValidationErrors: validationFeedback.resetFieldValidationErrors,
    setChannelsModalOpen,
    setAutoSaveStatus,
    setAutoSaveError,
  });

  const { formData, setFormData, setFormDataRaw, saving, setSaving } = init;
  const jev = useMobileProductJevClassification(formData, setFormData, visible);

  const existingProductImageCount = Array.isArray(product?.images) ? product.images.length : 0;
  const draftForm = useZodForm(createMobileProductFormSchema({
    draft: true,
    isStockistOnly,
    published: false,
    existingProductImageCount,
    requireInboundCostPrice: showInboundCostPrice,
  }), formData);
  const finalForm = useZodForm(createMobileProductFormSchema({
    draft: false,
    isStockistOnly,
    published: false,
    existingProductImageCount,
    requireInboundCostPrice: showInboundCostPrice,
  }), formData);

  const { canAutoSaveDraft, prepareSavePayload, flushDraftAutoSave, handleRequestClose } =
    useMobileProductDraftAutoSave({
      visible,
      saving,
      product,
      formData,
      setFormDataRaw,
      enableDraftAutoSave,
      onAutoSave,
      onClose,
      autoSaveError,
      setAutoSaveStatus,
      setAutoSaveError,
      draftFormEnqueueAndRun: draftForm.enqueueAndRun,
      presentValidationErrors: validationFeedback.presentValidationErrors,
      dirtyRef: init.dirtyRef,
      saveOperationIdRef: init.saveOperationIdRef,
      saveRequestedAtRef: init.saveRequestedAtRef,
      clientProductIdRef: init.clientProductIdRef,
      clientProductCodeRef: init.clientProductCodeRef,
      serverProductIdRef: init.serverProductIdRef,
      serverProductVersionRef: init.serverProductVersionRef,
      formDataRef: init.formDataRef,
      formRevisionRef: init.formRevisionRef,
      persistedRevisionRef: init.persistedRevisionRef,
      autoSaveTimerRef: init.autoSaveTimerRef,
      autoSavePausedRef: init.autoSavePausedRef,
      autoSaveRunnerRef: init.autoSaveRunnerRef,
      autoSaveQueueRef: init.autoSaveQueueRef,
      unconfirmedAutoSaveRef: init.unconfirmedAutoSaveRef,
    });

  const { handleSubmit } = useMobileProductSubmitFlow({
    saving,
    setSaving,
    product,
    inboundVariationCostPrice,
    draftFormValidateAndRun: draftForm.validateAndRun,
    finalFormValidateAndRun: finalForm.validateAndRun,
    canAutoSaveDraft,
    flushDraftAutoSave,
    prepareSavePayload,
    presentValidationErrors: validationFeedback.presentValidationErrors,
    onSave,
    onFinalized,
    onClose,
    setNameError: validationFeedback.setNameError,
    setCategoryError: validationFeedback.setCategoryError,
    setCostPriceError: validationFeedback.setCostPriceError,
    setUnitPriceError: validationFeedback.setUnitPriceError,
    setSupplierError: validationFeedback.setSupplierError,
    setDescriptionTechnicalValidationError: validationFeedback.setDescriptionTechnicalValidationError,
    setAutoSaveStatus,
    setAutoSaveError,
    saveOperationIdRef: init.saveOperationIdRef,
    saveRequestedAtRef: init.saveRequestedAtRef,
    serverProductIdRef: init.serverProductIdRef,
    dirtyRef: init.dirtyRef,
    formDataRef: init.formDataRef,
    formRevisionRef: init.formRevisionRef,
    persistedRevisionRef: init.persistedRevisionRef,
    autoSavePausedRef: init.autoSavePausedRef,
    unconfirmedAutoSaveRef: init.unconfirmedAutoSaveRef,
  });

  const tabs = useMobileProductFormTabs({
    activeTab,
    setActiveTab,
    formData,
    isStockistOnly,
    descriptionTechnicalValidationError: validationFeedback.descriptionTechnicalValidationError,
  });

  const { handleTouchStart, handleTouchEnd } = useProductFormSwipeNavigation({
    activeTab,
    enabledTabs: tabs.enabledTabs,
    onTabChange: tabs.handleTabChange,
  });

  const isDraftProduct =
    !product?.id ||
    Boolean(formData.isDraft || product?.is_draft || product?.isDraft || product?.status === 'draft');
  const varCount = Array.isArray(formData.variations) ? formData.variations.length : 0;
  const photoCount = Array.isArray(formData.images) ? formData.images.length : 0;
  const isService = formData.itemType === 'service' || formData.item_type === 'service';
  const channelsSummary = buildProductChannelsReadinessSummary(formData, {
    isService,
    isStockistOnly,
    hideCatalogPublicationStatus,
  });
  const showChannelsButton = channelsSummary.showErpChannel || channelsSummary.showCatalogChannel;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleRequestClose}>
      <View style={[styles.safeArea, dark && styles.darkBg, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
          <ProductFormHeader
            dark={dark}
            isExistingProduct={Boolean(product?.id)}
            productCode={formData.code}
            showChannelsButton={showChannelsButton}
            allChannelsReady={channelsSummary.allChannelsReady}
            channelsModalOpen={channelsModalOpen}
            onRequestClose={handleRequestClose}
            onOpenChannelsModal={() => setChannelsModalOpen(true)}
          />

          {channelsModalOpen ? (
            <ProductFormReadinessChecklist
              visible={channelsModalOpen}
              formData={formData}
              isService={isService}
              isStockistOnly={isStockistOnly}
              hideCatalogPublicationStatus={hideCatalogPublicationStatus}
              dark={dark}
              enabledTabs={tabs.enabledTabs}
              onClose={() => setChannelsModalOpen(false)}
              onSelectTab={(targetTab) => {
                setChannelsModalOpen(false);
                tabs.handleTabChange(targetTab);
              }}
            />
          ) : null}

          <View style={[styles.tabsContainer, dark && styles.darkTabsContainer]}>
            <ScrollView ref={tabs.tabScrollRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsContent}>
              <ProductFormTabNavigation
                tabs={tabs.visibleTabs}
                activeTab={activeTab}
                isTabDisabled={tabs.isTabDisabled}
                onTabChange={tabs.handleTabChange}
                dark={dark}
                variationCount={varCount}
                photoCount={photoCount}
              />
            </ScrollView>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
            <ProductFormTabContent
              activeTab={activeTab}
              formData={formData}
              setFormData={setFormData}
              product={product}
              dark={dark}
              isStockistOnly={isStockistOnly}
              canManageCategories={canManageCategories}
              canConfigureProductTaxes={canConfigureProductTaxes}
              showInboundCostPrice={showInboundCostPrice}
              nameError={validationFeedback.nameError}
              setNameError={validationFeedback.setNameError}
              categoryError={validationFeedback.categoryError}
              setCategoryError={validationFeedback.setCategoryError}
              costPriceError={validationFeedback.costPriceError}
              setCostPriceError={validationFeedback.setCostPriceError}
              unitPriceError={validationFeedback.unitPriceError}
              setUnitPriceError={validationFeedback.setUnitPriceError}
              supplierError={validationFeedback.supplierError}
              setSupplierError={validationFeedback.setSupplierError}
              ncmError={validationFeedback.ncmError}
              variationValidationTarget={validationFeedback.variationValidationTarget}
              clearVariationValidationTarget={validationFeedback.clearVariationValidationTarget}
              handleCategoryNamesResolved={init.handleCategoryNamesResolved}
              jev={jev}
            />
          </ScrollView>

          {autoSaveStatus !== 'idle' && (
            <Text accessibilityLiveRegion="polite" style={[styles.autoSaveStatus, autoSaveStatus === 'error' && styles.autoSaveStatusError, dark && autoSaveStatus !== 'error' && styles.autoSaveStatusDark]}>
              {autoSaveStatus === 'saving' ? 'Salvando rascunho…' : autoSaveStatus === 'saved' ? 'Rascunho salvo' : autoSaveError || 'Não foi possível salvar o rascunho.'}
            </Text>
          )}

          <ProductFormStepFooter
            dark={dark}
            isDraftProduct={isDraftProduct}
            handleSubmit={handleSubmit}
            saving={saving}
            autoSaveStatus={autoSaveStatus}
            handleRequestClose={handleRequestClose}
            isLastStep={tabs.isLastStep}
            handleNextStep={tabs.handleNextStep}
            product={product}
          />
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};
