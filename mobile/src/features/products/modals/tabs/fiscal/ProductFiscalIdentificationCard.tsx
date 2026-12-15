import { ChevronDown, FileText } from 'lucide-react-native';
import type React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CEST_OPTIONS } from '../../../domain/mobileProductFiscalOptions';
import { FormTextInput } from '../../../../../components/shared/FormTextInput';
import { styles } from './productFormFiscalTab.styles';
import { ProductFormNcmSuggestion } from './ProductFormNcmSuggestion';
import { formatMobileNcmSubtitle } from './useProductFiscalNcmSearch';

interface ProductFiscalIdentificationCardProps {
  formData: any;
  fiscal: any;
  dark: boolean;
  isStockistOnly: boolean;
  hasNcmError: boolean;
  ncmSearch: string;
  ncmResults: any[];
  ncmLoading: boolean;
  ncmCatalog: any;
  showCestPicker: boolean;
  setShowCestPicker: React.Dispatch<React.SetStateAction<boolean>>;
  ncmSuggestion?: { code: string; description: string } | null;
  isClassifyingNcm: boolean;
  onAcceptNcmSuggestion?: () => void;
  onRejectNcmSuggestion?: () => void;
  onChangeNcmSearch: (value: string) => void;
  onSelectNcmResult: (result: any) => void;
  onSetFiscalField: (field: string, val: any) => void;
}

/**
 * Cartão de identificação fiscal do item (NCM/CEST para produtos ou código LC 116 para serviços).
 */
export const ProductFiscalIdentificationCard: React.FC<
  ProductFiscalIdentificationCardProps
> = ({
  formData,
  fiscal,
  dark,
  isStockistOnly,
  hasNcmError,
  ncmSearch,
  ncmResults,
  ncmLoading,
  ncmCatalog,
  showCestPicker,
  setShowCestPicker,
  ncmSuggestion,
  isClassifyingNcm,
  onAcceptNcmSuggestion,
  onRejectNcmSuggestion,
  onChangeNcmSearch,
  onSelectNcmResult,
  onSetFiscalField,
}) => {
  const selectedCest = CEST_OPTIONS.find((option) => option.value === String(fiscal.cest || ''));

  return (
    <View style={[styles.card, dark && styles.darkCard]}>
      <View style={styles.cardHeader}>
        <FileText size={16} color="#2563eb" />
        <Text style={[styles.cardTitle, dark && styles.lightText]}>
          {formData.itemType === 'service'
            ? 'Informações Fiscais para NF-e'
            : 'Classificação Fiscal (NCM)'}
        </Text>
      </View>

      <View style={styles.field}>
        {formData.itemType === 'service' && !isStockistOnly && (
          <>
            <Text style={[styles.label, dark && styles.dimText]}>
              Código Municipal / Serviço (LC 116/03) <Text style={{ color: '#ef4444' }}>*</Text>
            </Text>
            <FormTextInput
              value={fiscal.codigoServico || ''}
              onChangeText={(value) =>
                onSetFiscalField('codigoServico', value.replace(/\D/g, '').slice(0, 8))
              }
              keyboardType="numeric"
              placeholder="Ex: 0101"
              placeholderTextColor="#94a3b8"
              style={[styles.input, dark && styles.darkInput, dark && styles.lightText]}
            />
          </>
        )}
        {formData.itemType !== 'service' && (
          <>
            <Text style={[styles.label, dark && styles.dimText]}>
              Código NCM (8 dígitos) <Text style={{ color: '#ef4444' }}>*</Text>
            </Text>
            <FormTextInput
              value={ncmSearch}
              onChangeText={onChangeNcmSearch}
              placeholder="Digite o código ou descrição do NCM"
              placeholderTextColor="#94a3b8"
              style={[
                styles.input,
                dark && styles.darkInput,
                dark && styles.lightText,
                hasNcmError && styles.errorInput,
              ]}
            />
            {hasNcmError && (
              <Text style={styles.errorText}>Informe um NCM válido com 8 dígitos.</Text>
            )}
            {ncmLoading && <Text style={styles.ncmDesc}>Pesquisando catálogo oficial...</Text>}
            {isClassifyingNcm && (
              <View style={styles.ncmClassificationStatus}>
                <ActivityIndicator size="small" color="#2563eb" />
                <Text style={styles.ncmDesc}>Jev está conferindo o NCM do produto...</Text>
              </View>
            )}
            {ncmSuggestion && !fiscal.ncm && (
              <ProductFormNcmSuggestion
                dark={dark}
                suggestion={ncmSuggestion}
                onAccept={onAcceptNcmSuggestion}
                onReject={onRejectNcmSuggestion}
              />
            )}
            {ncmResults.length > 0 && ncmSearch.trim().length >= 2 && (
              <View style={[styles.dropdownBox, dark && styles.darkCard]}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
                  {ncmResults.map((result: any) => (
                    <TouchableOpacity
                      key={result.code}
                      onPress={() => onSelectNcmResult(result)}
                      style={styles.dropdownItem}
                    >
                      <Text style={[styles.ncmCode, dark && styles.lightText]}>
                        {result.code}
                      </Text>
                      <Text style={styles.ncmDesc}>
                        {formatMobileNcmSubtitle(
                          result.official_description,
                          result.internal_description
                        )}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
            {ncmCatalog && (
              <View style={styles.ncmCatalogDetails}>
                <Text style={styles.ncmDesc}>
                  {formatMobileNcmSubtitle(
                    ncmCatalog.official_description,
                    ncmCatalog.internal_description
                  )}
                </Text>
                <Text
                  style={[
                    styles.ncmDesc,
                    {
                      color:
                        ncmCatalog.active && ncmCatalog.is_active !== false
                          ? '#15803d'
                          : '#b45309',
                    },
                  ]}
                >
                  {ncmCatalog.active && ncmCatalog.is_active !== false
                    ? 'Código ativo no catálogo oficial'
                    : 'Atenção: código inativo no catálogo oficial'}
                </Text>
              </View>
            )}
          </>
        )}
      </View>

      {!isStockistOnly &&
        formData.itemType !== 'service' &&
        ['201', '202', '500'].includes(fiscal.cst || '') && (
          <View style={styles.field}>
            <Text style={[styles.label, dark && styles.dimText]}>
              Código CEST (Substituição Tributária)
            </Text>
            <TouchableOpacity
              onPress={() => setShowCestPicker((visible) => !visible)}
              style={[styles.selectBtn, dark && styles.darkInput]}
              accessibilityRole="button"
              accessibilityLabel="Selecionar código CEST"
            >
              <Text style={[styles.selectBtnText, dark && styles.lightText]} numberOfLines={1}>
                {selectedCest?.label || 'Sem Substituição Tributária (Nenhum / Nulo)'}
              </Text>
              <ChevronDown size={14} color="#94a3b8" />
            </TouchableOpacity>
            {showCestPicker && (
              <View style={[styles.dropdownBox, dark && styles.darkCard]}>
                {CEST_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.value || 'none'}
                    onPress={() => {
                      onSetFiscalField('cest', option.value);
                      setShowCestPicker(false);
                    }}
                    style={styles.dropdownItem}
                  >
                    <Text style={[styles.dropdownItemText, dark && styles.lightText]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <FormTextInput
              value={fiscal.cest || ''}
              onChangeText={(v) => onSetFiscalField('cest', v.replace(/\D/g, '').slice(0, 7))}
              keyboardType="numeric"
              placeholder="Ou digite outro CEST (7 dígitos)..."
              placeholderTextColor="#94a3b8"
              style={[styles.input, dark && styles.darkInput, dark && styles.lightText]}
            />
          </View>
        )}
    </View>
  );
};
