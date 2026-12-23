import { Check, Plus, Square, Trash2 } from 'lucide-react-native';
import { Text, TouchableOpacity, View } from 'react-native';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import {
  createCustomerContact,
  CUSTOMER_CONTACT_TYPES,
  formatPersonPhone,
} from '../../../../../shared-utils/people/customerContacts';
import { CustomerChoiceField, CustomerTextField } from './CustomerFormFields';
import type { CustomerRegistrationInput } from './customerRegistrationService';
import { customerFormStyles as styles, type CustomerFormColors } from './customerRegistrationStyles';

export function CustomerContactsFields({ colors, disabled }: { colors: CustomerFormColors; disabled: boolean }) {
  const { control, setValue, clearErrors, formState: { errors } } = useFormContext<CustomerRegistrationInput>();
  const { fields, append, remove } = useFieldArray({ control, name: 'contacts' });
  const contacts = useWatch({ control, name: 'contacts' }) ?? [];
  const noPhone = Boolean(useWatch({ control, name: 'noPhone' }));
  const buttonText = [styles.label, { color: colors.blue }];

  return (
    <View style={styles.field}>
      <View style={styles.toolbar}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }]}>Contatos</Text>
        <TouchableOpacity
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Novo contato"
          onPress={() => append(createCustomerContact('third_party'), { shouldFocus: false })}
          style={[styles.action, styles.row, { alignItems: 'center', gap: 4 }]}
        >
          <Plus size={16} color={colors.blue} />
          <Text style={buttonText}>Novo</Text>
        </TouchableOpacity>
      </View>
      <View style={[styles.list, { borderColor: colors.border }]}>
        {fields.map((field, index) => {
          const first = index === 0;
          const contact = contacts[index];
          const label = first ? 'Telefone principal' : `Telefone do contato ${index + 1}`;
          const phoneDisabled = first && noPhone;
          const canConfirm = !phoneDisabled && /\d/.test(contact?.phone ?? '') && !disabled;
          return (
            <View key={field.id} style={[
              styles.contact,
              !first && styles.contactSeparator,
              { borderColor: colors.border },
            ]}>
              <View style={styles.toolbar}>
                <Text style={[styles.contactLabel, { color: colors.muted }]}>
                  {first ? 'Contato principal' : `Contato ${index + 1}`}
                </Text>
                {first ? (
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityLabel="Sem telefone"
                    accessibilityState={{ checked: noPhone, disabled }}
                    disabled={disabled}
                    style={styles.action}
                    onPress={() => {
                      setValue('noPhone', !noPhone);
                      if (!noPhone) setValue('contacts.0.phone', '');
                      setValue('phoneConfirmed', false);
                      clearErrors(['contacts.0', 'phoneConfirmed']);
                    }}
                  >
                    <Text style={buttonText}>{noPhone ? 'S/ Telefone' : 'Não possui?'}</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Remover contato ${index + 1}`}
                    disabled={disabled}
                    onPress={() => remove(index)}
                    style={styles.action}
                  >
                    <Trash2 size={18} color={colors.error} />
                  </TouchableOpacity>
                )}
              </View>
              <View style={[styles.row, { alignItems: 'flex-end' }]}>
                <View style={styles.column}>
                  <CustomerTextField
                    colors={colors}
                    name={`contacts.${index}.phone`}
                    label="Telefone"
                    accessibilityLabel={label}
                    format={formatPersonPhone}
                    keyboardType="phone-pad"
                    required={!phoneDisabled}
                    placeholder={phoneDisabled ? 'Sem telefone' : '(00) 00000-0000'}
                    disabled={disabled || phoneDisabled}
                    onEdit={first ? () => {
                      setValue('phoneConfirmed', false);
                      clearErrors('phoneConfirmed');
                    } : undefined}
                  />
                </View>
                {first && (
                  <Controller
                    name="phoneConfirmed"
                    control={control}
                    render={({ field: confirmation, fieldState }) => (
                      <TouchableOpacity
                        accessibilityRole="checkbox"
                        accessibilityLabel="Confirmar número para contato"
                        accessibilityState={{ checked: Boolean(confirmation.value), disabled: !canConfirm }}
                        disabled={!canConfirm}
                        onPress={() => confirmation.onChange(!confirmation.value)}
                        style={[styles.action, styles.choice, {
                          alignSelf: 'flex-end',
                          borderColor: fieldState.invalid ? colors.error : colors.border,
                          backgroundColor: confirmation.value ? colors.selected : colors.background,
                        }, !canConfirm && styles.disabled]}
                      >
                        {confirmation.value
                          ? <Check size={18} color={colors.blue} />
                          : <Square size={16} color={colors.muted} />}
                      </TouchableOpacity>
                    )}
                  />
                )}
              </View>
              {first && errors.phoneConfirmed?.message && (
                <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                  {errors.phoneConfirmed.message}
                </Text>
              )}
              <View style={styles.row}>
                <View style={styles.column}>
                  <CustomerChoiceField
                    colors={colors}
                    name={`contacts.${index}.type`}
                    label="Tipo"
                    prefix={`Tipo do contato ${index + 1}`}
                    options={CUSTOMER_CONTACT_TYPES}
                    disabled={disabled || phoneDisabled}
                  />
                </View>
                {!phoneDisabled && contact?.type === 'third_party' && (
                  <View style={styles.column}>
                    <CustomerTextField
                      colors={colors}
                      name={`contacts.${index}.name`}
                      label="Nome do contato"
                      accessibilityLabel={`Nome do contato ${index + 1}`}
                      disabled={disabled}
                      autoCapitalize="words"
                      required
                    />
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
