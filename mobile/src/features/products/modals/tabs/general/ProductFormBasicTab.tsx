import type React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Settings } from 'lucide-react-native';
import { OpportunitySelectModal } from '../../components/OpportunitySelectModal';
import { CategoryMultiSelectList } from '../../components/CategoryMultiSelectList';
import { CategoriesManagerModal } from '../../managers/CategoriesManagerModal';
import { PRODUCT_NAME_REQUIRED_MESSAGE } from '../../../../../../../shared-utils/productNameRequirement';
import { FormTextInput } from '../../../../../components/shared/FormTextInput';
import { styles } from './productFormBasicTab.styles';
import { ProductFormOriginAndModeFields } from './ProductFormOriginAndModeFields';
import { ProductFormOpportunitySection } from './ProductFormOpportunitySection';
import { useProductFormBasicTab } from './useProductFormBasicTab';

interface Props {
  formData: any;
  setFormData: (fn: (prev: any) => any) => void;
  dark: boolean;
  isStockistOnly?: boolean;
  isExistingProduct?: boolean;
  canManageCategories?: boolean;
  nameError?: boolean;
  onNameValidationCleared?: () => void;
  categoryError?: boolean;
  onCategoryValidationCleared?: () => void;
  onCategoryNamesResolved?: (categoryIds: string[], names: string[]) => void;
  onFieldFocus?: (fieldName: string) => void;
  onFieldBlur?: (fieldName: string) => void;
}

export const ProductFormBasicTab: React.FC<Props> = ({
  formData,
  setFormData,
  dark,
  isStockistOnly = false,
  isExistingProduct = false,
  canManageCategories = false,
  nameError = false,
  onNameValidationCleared,
  categoryError = false,
  onCategoryValidationCleared,
  onCategoryNamesResolved,
  onFieldFocus,
  onFieldBlur,
}) => {
  const {
    categories,
    filteredCategories,
    selectedCategoryIds,
    selectedOpportunity,
    modalOpportunities,
    showOpportunityModal,
    setShowOpportunityModal,
    showCategoriesManager,
    setShowCategoriesManager,
    refreshCategories,
    setField,
    handleToggleCategory,
    handleSelectOrigin,
    handleSelectProductMode,
    handleNameChange,
    handleNameBlur,
    isNormal,
    isSalvado,
    isUsado,
    isMultiVariationMode,
    isOpportunityDisabled,
  } = useProductFormBasicTab({
    formData,
    setFormData,
    isExistingProduct,
    onNameValidationCleared,
    onCategoryValidationCleared,
    onCategoryNamesResolved,
    onFieldBlur,
  });

  return (
    <View style={styles.container}>
      <ProductFormOriginAndModeFields
        itemType={formData.itemType}
        dark={dark}
        nameError={nameError}
        isNormal={isNormal}
        isSalvado={isSalvado}
        isUsado={isUsado}
        isMultiVariationMode={isMultiVariationMode}
        onSelectOrigin={handleSelectOrigin}
        onSelectProductMode={handleSelectProductMode}
      />

      {/* NOME DO PRODUTO */}
      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, dark && styles.lightLabel]}>
            NOME <Text style={styles.required}>*</Text>
          </Text>
        </View>

        <FormTextInput
          value={formData.name || ''}
          accessibilityLabel="Nome do produto"
          accessibilityHint={nameError ? PRODUCT_NAME_REQUIRED_MESSAGE : undefined}
          onFocus={() => onFieldFocus?.('name')}
          onChangeText={handleNameChange}
          onBlur={handleNameBlur}
          placeholder="Digite o nome interno do produto (ex: SOFA 3 LUG)..."
          placeholderTextColor="#94a3b8"
          style={[
            styles.input,
            dark && styles.darkInput,
            dark && styles.lightText,
            nameError && styles.errorInput,
          ]}
        />
      </View>

      {/* CATEGORIA(S) */}
      {formData.itemType !== 'service' && (
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <View style={styles.labelBadgeRow}>
              <Text style={[styles.label, dark && styles.lightLabel, categoryError && styles.errorLabel]}>
                CATEGORIA(S) <Text style={styles.required}>*</Text>
              </Text>
              <View style={styles.catalogBadge}>
                <Text style={styles.catalogBadgeText}>CATÁLOGO</Text>
              </View>
              {canManageCategories && (
                <TouchableOpacity
                  onPress={() => setShowCategoriesManager(true)}
                  style={styles.manageCategoriesButton}
                  accessibilityRole="button"
                  accessibilityLabel="Gerenciar categorias de produtos"
                >
                  <Text style={styles.manageCategoriesText}>GERENCIAR</Text>
                  <Settings size={12} color="#64748b" />
                </TouchableOpacity>
              )}
            </View>
            {selectedCategoryIds.length > 0 && (
              <Text style={styles.selectedCategoryCount}>
                {selectedCategoryIds.length} selecionada{selectedCategoryIds.length > 1 ? 's' : ''}
              </Text>
            )}
          </View>

          <CategoryMultiSelectList
            categories={categories}
            filteredCategories={filteredCategories}
            selectedCategoryIds={selectedCategoryIds}
            onToggleCategory={handleToggleCategory}
            dark={dark}
            hasValidationError={categoryError}
          />
        </View>
      )}

      {!isStockistOnly && (
        <ProductFormOpportunitySection
          itemType={formData.itemType}
          productKind={formData.productKind}
          selectedOpportunity={selectedOpportunity}
          isDisabled={isOpportunityDisabled}
          dark={dark}
          onOpenSelector={() => setShowOpportunityModal(true)}
        />
      )}

      {/* OBSERVAÇÕES INTERNAS */}
      <View style={styles.field}>
        <Text style={[styles.label, dark && styles.lightLabel]}>OBSERVAÇÕES INTERNAS</Text>
        <FormTextInput
          value={formData.observations || ''}
          onChangeText={(val) => setField('observations', val)}
          placeholder="Digite notas internas sobre este produto, processos ou detalhes específicos..."
          placeholderTextColor="#94a3b8"
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          style={[styles.textarea, dark && styles.darkInput, dark && styles.lightText]}
        />
      </View>

      <OpportunitySelectModal
        visible={showOpportunityModal}
        opportunities={modalOpportunities}
        selectedOpportunityId={formData.opportunityId}
        onSelect={(id) => setField('opportunityId', id)}
        onClose={() => setShowOpportunityModal(false)}
        dark={dark}
      />
      <CategoriesManagerModal
        visible={showCategoriesManager && canManageCategories}
        dark={dark}
        onCategoriesUpdated={() => {
          void refreshCategories();
        }}
        onClose={() => {
          setShowCategoriesManager(false);
          void refreshCategories();
        }}
      />
    </View>
  );
};
