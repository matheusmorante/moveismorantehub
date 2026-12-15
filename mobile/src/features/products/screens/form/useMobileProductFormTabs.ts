import { useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';
import { isMobileProductDescriptionTabDisabled } from '../../domain/mobileProductFormErrorNavigation';
import { TABS, type TabId } from '../productFormTabs';

interface UseMobileProductFormTabsParams {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  formData: any;
  isStockistOnly: boolean;
  descriptionTechnicalValidationError: boolean;
}

/**
 * Manages enabled/visible tabs, fallback when tabs become disabled, and tab scroll stepping.
 */
export function useMobileProductFormTabs({
  activeTab,
  setActiveTab,
  formData,
  isStockistOnly,
  descriptionTechnicalValidationError,
}: UseMobileProductFormTabsParams) {
  const tabScrollRef = useRef<ScrollView>(null);

  const categoryIds: string[] =
    Array.isArray(formData.categoryIds) && formData.categoryIds.length
      ? formData.categoryIds
      : formData.categoryId
        ? [formData.categoryId]
        : [];
  const hasCategory = categoryIds.length > 0;
  const hasProductName = String(formData.name || '').trim().length >= 2;

  const isTabDisabled = (tabId: TabId) => {
    if (tabId === 'technical') return !hasCategory;
    if (tabId === 'description') {
      return isMobileProductDescriptionTabDisabled({
        hasCategory,
        hasProductName,
        hasTechnicalValidationError: descriptionTechnicalValidationError,
      });
    }
    return false;
  };

  const visibleTabs = TABS.filter(
    (tab) => !tab.condition || tab.condition(formData, isStockistOnly)
  );
  const enabledTabs = visibleTabs.filter((tab) => !isTabDisabled(tab.id));

  useEffect(() => {
    if (isTabDisabled(activeTab)) setActiveTab('geral');
    else if (!visibleTabs.some((tab) => tab.id === activeTab)) setActiveTab('geral');
  }, [
    activeTab,
    formData.itemType,
    hasCategory,
    hasProductName,
    descriptionTechnicalValidationError,
    isStockistOnly,
  ]);

  const handleTabChange = (tabId: TabId) => {
    if (isTabDisabled(tabId)) return;
    setActiveTab(tabId);
    const idx = visibleTabs.findIndex((t) => t.id === tabId);
    if (idx >= 0) {
      tabScrollRef.current?.scrollTo({ x: idx * 90, animated: true });
    }
  };

  const activeStepIndex = enabledTabs.findIndex((tab) => tab.id === activeTab);
  const isLastStep = activeStepIndex < 0 || activeStepIndex === enabledTabs.length - 1;
  const handleNextStep = () => {
    const nextTab = enabledTabs[activeStepIndex + 1];
    if (nextTab) handleTabChange(nextTab.id);
  };

  return {
    tabScrollRef,
    isTabDisabled,
    visibleTabs,
    enabledTabs,
    handleTabChange,
    isLastStep,
    handleNextStep,
  };
}
