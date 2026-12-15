import type React from 'react';
import { View } from 'react-native';
import { updateProductFiscalCst } from '../../../../../../../shared-utils/productFiscalCst';
import { ProductFiscalIdentificationCard } from './ProductFiscalIdentificationCard';
import { ProductFiscalTaxesCard } from './ProductFiscalTaxesCard';
import { styles } from './productFormFiscalTab.styles';
import { useProductFiscalNcmSearch } from './useProductFiscalNcmSearch';
import { useProductFiscalPickerState } from './useProductFiscalPickerState';

interface Props {
  formData: any;
  setFormData: (fn: (prev: any) => any) => void;
  dark: boolean;
  canConfigureProductTaxes: boolean;
  isStockistOnly?: boolean;
  hasNcmError?: boolean;
  ncmSuggestion?: { code: string; description: string } | null;
  isClassifyingNcm?: boolean;
  onAcceptNcmSuggestion?: () => void;
  onRejectNcmSuggestion?: () => void;
}

/**
 * Aba fiscal do formulário mobile de produto: orquestra busca NCM e cartões tributários.
 */
export const ProductFormFiscalTab: React.FC<Props> = ({
  formData,
  setFormData,
  dark,
  canConfigureProductTaxes,
  isStockistOnly = false,
  hasNcmError = false,
  ncmSuggestion,
  isClassifyingNcm = false,
  onAcceptNcmSuggestion,
  onRejectNcmSuggestion,
}) => {
  const pickerState = useProductFiscalPickerState({
    canConfigureProductTaxes,
    itemType: formData.itemType,
  });
  const ncmState = useProductFiscalNcmSearch({
    itemType: formData.itemType,
    ncmValue: formData.fiscal?.ncm,
    setFormData,
  });

  const fiscal = formData.fiscal || {};

  const setFiscalField = (field: string, val: any) => {
    setFormData((prev) => ({
      ...prev,
      fiscal: {
        ...(prev.fiscal || {}),
        [field]: val,
      },
    }));
  };

  const updateFiscalCst = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      fiscal: updateProductFiscalCst(prev.fiscal, value),
    }));
  };

  return (
    <View style={styles.container}>
      <ProductFiscalIdentificationCard
        formData={formData}
        fiscal={fiscal}
        dark={dark}
        isStockistOnly={isStockistOnly}
        hasNcmError={hasNcmError}
        ncmSearch={ncmState.ncmSearch}
        ncmResults={ncmState.ncmResults}
        ncmLoading={ncmState.ncmLoading}
        ncmCatalog={ncmState.ncmCatalog}
        showCestPicker={pickerState.showCestPicker}
        setShowCestPicker={pickerState.setShowCestPicker}
        ncmSuggestion={ncmSuggestion}
        isClassifyingNcm={isClassifyingNcm}
        onAcceptNcmSuggestion={onAcceptNcmSuggestion}
        onRejectNcmSuggestion={onRejectNcmSuggestion}
        onChangeNcmSearch={ncmState.handleNcmSearchChange}
        onSelectNcmResult={ncmState.selectNcmResult}
        onSetFiscalField={setFiscalField}
      />

      {!isStockistOnly && (
        <ProductFiscalTaxesCard
          itemType={formData.itemType}
          fiscal={fiscal}
          dark={dark}
          canConfigureProductTaxes={canConfigureProductTaxes}
          showCfopPicker={pickerState.showCfopPicker}
          setShowCfopPicker={pickerState.setShowCfopPicker}
          showCsosnPicker={pickerState.showCsosnPicker}
          setShowCsosnPicker={pickerState.setShowCsosnPicker}
          showOrigemPicker={pickerState.showOrigemPicker}
          setShowOrigemPicker={pickerState.setShowOrigemPicker}
          showPisPicker={pickerState.showPisPicker}
          setShowPisPicker={pickerState.setShowPisPicker}
          showCofinsPicker={pickerState.showCofinsPicker}
          setShowCofinsPicker={pickerState.setShowCofinsPicker}
          onSetFiscalField={setFiscalField}
          onUpdateFiscalCst={updateFiscalCst}
        />
      )}
    </View>
  );
};
