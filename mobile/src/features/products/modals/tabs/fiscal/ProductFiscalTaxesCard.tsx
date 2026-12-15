import { ChevronDown } from 'lucide-react-native';
import type React from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  CSOSN_OPTIONS,
  MOBILE_SERVICE_CFOP_OPTIONS,
  ORIGEM_OPTIONS,
  PIS_COFINS_OPTIONS,
  resolveMobileServiceCfopLabel,
} from '../../../domain/mobileProductFiscalOptions';
import { FormTextInput } from '../../../../../components/shared/FormTextInput';
import { styles } from './productFormFiscalTab.styles';

interface ProductFiscalTaxesCardProps {
  itemType: string | undefined;
  fiscal: any;
  dark: boolean;
  canConfigureProductTaxes: boolean;
  showCfopPicker: boolean;
  setShowCfopPicker: React.Dispatch<React.SetStateAction<boolean>>;
  showCsosnPicker: boolean;
  setShowCsosnPicker: React.Dispatch<React.SetStateAction<boolean>>;
  showOrigemPicker: boolean;
  setShowOrigemPicker: React.Dispatch<React.SetStateAction<boolean>>;
  showPisPicker: boolean;
  setShowPisPicker: React.Dispatch<React.SetStateAction<boolean>>;
  showCofinsPicker: boolean;
  setShowCofinsPicker: React.Dispatch<React.SetStateAction<boolean>>;
  onSetFiscalField: (field: string, val: any) => void;
  onUpdateFiscalCst: (value: string) => void;
}

/**
 * Cartão de configuração tributária (CFOP, CSOSN/CST, Origem, alíquotas e PIS/COFINS).
 */
export const ProductFiscalTaxesCard: React.FC<ProductFiscalTaxesCardProps> = ({
  itemType,
  fiscal,
  dark,
  canConfigureProductTaxes,
  showCfopPicker,
  setShowCfopPicker,
  showCsosnPicker,
  setShowCsosnPicker,
  showOrigemPicker,
  setShowOrigemPicker,
  showPisPicker,
  setShowPisPicker,
  showCofinsPicker,
  setShowCofinsPicker,
  onSetFiscalField,
  onUpdateFiscalCst,
}) => {
  const currentCsosn = fiscal.cst || '103';
  const selectedCsosn = CSOSN_OPTIONS.find((c) => c.value === currentCsosn);
  const selectedOrigem = ORIGEM_OPTIONS.find((o) => o.value === String(fiscal.origem ?? '0'));

  return (
    <View style={[styles.card, dark && styles.darkCard]}>
      <Text style={[styles.cardTitle, dark && styles.lightText]}>
        Regime Tributário & Tributos
      </Text>
      {!canConfigureProductTaxes && (
        <Text style={[styles.permissionNote, dark && styles.dimText]}>
          Seu perfil pode consultar os dados fiscais, mas não alterar configurações de impostos.
        </Text>
      )}
      <View
        pointerEvents={canConfigureProductTaxes ? 'auto' : 'none'}
        style={[styles.taxFields, !canConfigureProductTaxes && styles.disabledTaxFields]}
      >
        {itemType === 'service' && (
          <View style={styles.field}>
            <Text style={[styles.label, dark && styles.dimText]}>CFOP Padrão (Municipal)</Text>
            <TouchableOpacity
              disabled={!canConfigureProductTaxes}
              accessibilityState={{ disabled: !canConfigureProductTaxes }}
              onPress={() => setShowCfopPicker(!showCfopPicker)}
              style={[styles.selectBtn, dark && styles.darkInput]}
            >
              <Text style={[styles.selectBtnText, dark && styles.lightText]} numberOfLines={1}>
                {resolveMobileServiceCfopLabel(fiscal.cfop)}
              </Text>
              <ChevronDown size={14} color="#94a3b8" />
            </TouchableOpacity>
            {showCfopPicker && (
              <View style={[styles.dropdownBox, dark && styles.darkCard]}>
                {MOBILE_SERVICE_CFOP_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    disabled={!canConfigureProductTaxes}
                    accessibilityState={{ disabled: !canConfigureProductTaxes }}
                    onPress={() => {
                      onSetFiscalField('cfop', opt.value);
                      setShowCfopPicker(false);
                    }}
                    style={styles.dropdownItem}
                  >
                    <Text style={[styles.dropdownItemText, dark && styles.lightText]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.field}>
          <Text style={[styles.label, dark && styles.dimText]}>
            {itemType === 'service'
              ? 'CST / CSOSN ISSQN'
              : 'CST / CSOSN ICMS (Simples Nacional)'}
          </Text>
          <TouchableOpacity
            disabled={!canConfigureProductTaxes}
            accessibilityState={{ disabled: !canConfigureProductTaxes }}
            onPress={() => setShowCsosnPicker(!showCsosnPicker)}
            style={[styles.selectBtn, dark && styles.darkInput]}
          >
            <Text style={[styles.selectBtnText, dark && styles.lightText]} numberOfLines={1}>
              {selectedCsosn?.label || CSOSN_OPTIONS[1].label}
            </Text>
            <ChevronDown size={14} color="#94a3b8" />
          </TouchableOpacity>
          {showCsosnPicker && (
            <View style={[styles.dropdownBox, dark && styles.darkCard]}>
              {CSOSN_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  disabled={!canConfigureProductTaxes}
                  accessibilityState={{ disabled: !canConfigureProductTaxes }}
                  onPress={() => {
                    setShowCsosnPicker(false);
                    if (opt.value === currentCsosn) return;
                    if (itemType === 'service') {
                      onUpdateFiscalCst(opt.value);
                      return;
                    }
                    Alert.alert(
                      'Confirmar alteração de CSOSN?',
                      `Tem certeza de que deseja alterar o CSOSN de ${currentCsosn} para ${opt.value}? Essa classificação pode mudar a tributação da operação.`,
                      [
                        { text: 'Não, manter atual', style: 'cancel' },
                        {
                          text: 'Sim, alterar',
                          onPress: () => onUpdateFiscalCst(opt.value),
                        },
                      ]
                    );
                  }}
                  style={styles.dropdownItem}
                >
                  <Text style={[styles.dropdownItemText, dark && styles.lightText]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {itemType !== 'service' && (
          <View style={styles.field}>
            <Text style={[styles.label, dark && styles.dimText]}>Origem da Mercadoria</Text>
            <TouchableOpacity
              disabled={!canConfigureProductTaxes}
              accessibilityState={{ disabled: !canConfigureProductTaxes }}
              onPress={() => setShowOrigemPicker(!showOrigemPicker)}
              style={[styles.selectBtn, dark && styles.darkInput]}
            >
              <Text style={[styles.selectBtnText, dark && styles.lightText]} numberOfLines={1}>
                {selectedOrigem?.label || '0 - Nacional'}
              </Text>
              <ChevronDown size={14} color="#94a3b8" />
            </TouchableOpacity>
            {showOrigemPicker && (
              <View style={[styles.dropdownBox, dark && styles.darkCard]}>
                {ORIGEM_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    disabled={!canConfigureProductTaxes}
                    accessibilityState={{ disabled: !canConfigureProductTaxes }}
                    onPress={() => {
                      onSetFiscalField('origem', opt.value);
                      setShowOrigemPicker(false);
                    }}
                    style={styles.dropdownItem}
                  >
                    <Text style={[styles.dropdownItemText, dark && styles.lightText]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.field}>
          <Text style={[styles.label, dark && styles.dimText]}>
            {itemType === 'service' ? 'Alíquota ISS (%)' : 'Alíquota ICMS (%)'}
          </Text>
          <FormTextInput
            editable={canConfigureProductTaxes}
            accessibilityState={{ disabled: !canConfigureProductTaxes }}
            value={
              itemType === 'service'
                ? String(fiscal.issPercent ?? 0)
                : String(fiscal.icmsPercent ?? 0)
            }
            onChangeText={(v) =>
              onSetFiscalField(itemType === 'service' ? 'issPercent' : 'icmsPercent', v)
            }
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#94a3b8"
            style={[styles.input, dark && styles.darkInput, dark && styles.lightText]}
          />
        </View>

        {(['pisCst', 'cofinsCst'] as const).map((field) => {
          const isPis = field === 'pisCst';
          const visible = isPis ? showPisPicker : showCofinsPicker;
          const setVisible = isPis ? setShowPisPicker : setShowCofinsPicker;
          const value = fiscal[field] || '99';
          const selected = PIS_COFINS_OPTIONS.find((option) => option.value === value);
          return (
            <View key={field} style={styles.field}>
              <Text style={[styles.label, dark && styles.dimText]}>
                {isPis ? 'PIS CST' : 'COFINS CST'}
              </Text>
              <TouchableOpacity
                disabled={!canConfigureProductTaxes}
                accessibilityState={{ disabled: !canConfigureProductTaxes }}
                onPress={() => setVisible(!visible)}
                style={[styles.selectBtn, dark && styles.darkInput]}
              >
                <Text style={[styles.selectBtnText, dark && styles.lightText]} numberOfLines={1}>
                  {selected?.label || value}
                </Text>
                <ChevronDown size={14} color="#94a3b8" />
              </TouchableOpacity>
              {visible && (
                <View style={[styles.dropdownBox, dark && styles.darkCard]}>
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
                    {PIS_COFINS_OPTIONS.map((option) => (
                      <TouchableOpacity
                        key={option.value}
                        disabled={!canConfigureProductTaxes}
                        accessibilityState={{ disabled: !canConfigureProductTaxes }}
                        onPress={() => {
                          onSetFiscalField(field, option.value);
                          setVisible(false);
                        }}
                        style={styles.dropdownItem}
                      >
                        <Text style={[styles.dropdownItemText, dark && styles.lightText]}>
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
};
