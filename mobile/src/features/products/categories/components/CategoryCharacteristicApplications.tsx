import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { matchesSearchText } from '../../../../../../shared-utils/core/searchText';
import type { CharacteristicCategoryApplication } from '../../../../../../shared-utils/catalog/categoryCharacteristicApplication';
import {
  isAlwaysAddedOptionalIdentityCharacteristicName,
  isCatalogNeverRequiredCharacteristicName,
} from '../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { isDiningSetCategoryName } from '../../../../../../shared-utils/productCategoryResolution';
import { isDedicatedChairCountCharacteristic } from '../../../../../../shared-utils/productTechnicalFieldRules';

type ApplicationChoice = 'unavailable' | 'optional_added' | 'optional' | 'required';
const CHOICES: Array<{ value: ApplicationChoice; label: string }> = [
  { value: 'unavailable', label: 'N/A' },
  { value: 'optional_added', label: 'Opcional — já adicionada' },
  { value: 'optional', label: 'Opcional — não adicionada' },
  { value: 'required', label: 'Obrigatória' },
];

interface Props {
  dark: boolean;
  disabled: boolean;
  categoryName: string;
  items: CharacteristicCategoryApplication[];
  onChange: React.Dispatch<React.SetStateAction<CharacteristicCategoryApplication[]>>;
}

export const CategoryCharacteristicApplications: React.FC<Props> = ({
  dark, disabled, categoryName, items, onChange,
}) => {
  const [search, setSearch] = useState('');
  const matching = items.filter((item) => matchesSearchText(item.name, search));

  return (
    <View style={styles.container}>
      <Text style={[styles.heading, dark && styles.light]}>Aplicação das características</Text>
      <Text style={styles.helper}>Escolha as características que já aparecem no cadastro de produto.</Text>
      <TextInput
        accessibilityLabel="Pesquisar características para esta categoria"
        value={search}
        onChangeText={setSearch}
        editable={!disabled}
        placeholder="Pesquisar característica..."
        placeholderTextColor="#94a3b8"
        style={[styles.search, dark && styles.searchDark, dark && styles.light]}
      />
      {matching.length === 0 ? <Text style={styles.helper}>Nenhuma característica encontrada.</Text> : null}
      {matching.map((item) => {
        const chairNotApplicable = isDedicatedChairCountCharacteristic(item.name) &&
          !isDiningSetCategoryName(categoryName);
        const alwaysAddedIdentity = isAlwaysAddedOptionalIdentityCharacteristicName(item.name);
        const selected: ApplicationChoice = alwaysAddedIdentity
          ? 'optional_added'
          : chairNotApplicable
          ? 'unavailable'
          : isDedicatedChairCountCharacteristic(item.name) && item.application === 'unavailable'
            ? 'optional'
          : item.application === 'optional' && item.showByDefault ? 'optional_added' : item.application;
        return (
          <View key={item.attributeId} style={[styles.row, dark && styles.rowDark]}>
            <Text style={[styles.name, dark && styles.light]}>{item.name}</Text>
            <View style={styles.choices} accessibilityRole="radiogroup">
              {CHOICES.map((choice) => {
          const choiceDisabled = disabled || chairNotApplicable || alwaysAddedIdentity ||
                  ((choice.value === 'required' || choice.value === 'unavailable') &&
                    isCatalogNeverRequiredCharacteristicName(item.name));
          if (alwaysAddedIdentity && choice.value !== 'optional_added') return null;
                const checked = selected === choice.value;
                return (
                  <TouchableOpacity
                    key={choice.value}
                    accessibilityRole="radio"
                    accessibilityLabel={`${item.name}: ${choice.label}`}
                    accessibilityState={{ checked, disabled: choiceDisabled }}
                    disabled={choiceDisabled}
                    onPress={() => onChange((previous) => previous.map((current) =>
                      current.attributeId === item.attributeId
                        ? {
                            ...current,
                            application: choice.value === 'optional_added' ? 'optional' : choice.value,
                            showByDefault: choice.value === 'optional_added',
                          }
                        : current
                    ))}
                    style={[styles.choice, checked && styles.choiceSelected, choiceDisabled && styles.disabled]}
                  >
                    <Text style={[styles.choiceText, dark && styles.light, checked && styles.choiceTextSelected]}>
                      {choice.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 8, marginTop: 12 },
  heading: { color: '#475569', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  helper: { color: '#64748b', fontSize: 11 },
  search: { borderBottomWidth: 1, borderBottomColor: '#cbd5e1', color: '#1e293b', paddingVertical: 8 },
  searchDark: { borderBottomColor: '#475569' },
  row: { borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingVertical: 10, gap: 8 },
  rowDark: { borderBottomColor: '#334155' },
  name: { color: '#334155', fontWeight: '700', fontSize: 12 },
  light: { color: '#e2e8f0' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 6 },
  choiceSelected: { borderColor: '#2563eb', backgroundColor: '#dbeafe' },
  choiceText: { fontSize: 10, color: '#475569' },
  choiceTextSelected: { color: '#1d4ed8', fontWeight: '700' },
  disabled: { opacity: 0.45 },
});
