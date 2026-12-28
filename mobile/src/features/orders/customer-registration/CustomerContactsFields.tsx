import { Check, GripVertical, Plus, Square, Trash2 } from 'lucide-react-native';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import {
  createCustomerContact,
  CUSTOMER_CONTACT_TYPES,
  formatPersonPhone,
} from '../../../../../shared-utils/people/customerContacts';
import { CustomerChoiceField, CustomerTextField } from './CustomerFormFields';
import type { CustomerRegistrationInput } from './customerRegistrationService';
import { customerFormStyles as styles, type CustomerFormColors } from './customerRegistrationStyles';
import { useContactReorder } from './useContactReorder';

interface CustomerContactsFieldsProps {
  colors: CustomerFormColors;
  disabled: boolean;
  onDragStateChange?: (dragging: boolean) => void;
}

export function CustomerContactsFields({ colors, disabled, onDragStateChange }: CustomerContactsFieldsProps) {
  const { control, setValue, clearErrors, formState: { errors } } = useFormContext<CustomerRegistrationInput>();
  const { fields, append, remove, move } = useFieldArray({ control, name: 'contacts' });
  const contacts = useWatch({ control, name: 'contacts' }) ?? [];
  const noPhone = Boolean(useWatch({ control, name: 'noPhone' }));
  const buttonText = [styles.label, { color: colors.blue }];
  const canReorder = !disabled && fields.length > 1;

  const handleMove = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= fields.length ||
      toIndex >= fields.length
    ) {
      return;
    }
    move(fromIndex, toIndex);
    if (fromIndex === 0 || toIndex === 0) {
      if (noPhone) setValue('noPhone', false);
      setValue('phoneConfirmed', false);
      clearErrors('phoneConfirmed');
    }
    clearErrors('contacts');
  };

  const { draggingIndex, dragOffsetY, registerRowHeight, getPanHandlers, getRowShift } = useContactReorder({
    itemCount: fields.length,
    disabled,
    onMove: handleMove,
    onDragStateChange,
  });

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
          const isDragging = draggingIndex === index;
          const shiftY = getRowShift(index);
          const handleLabel = first
            ? 'Arrastar contato principal para ordenar'
            : `Arrastar contato ${index + 1} para ordenar`;
          const accessibilityActions = [
            ...(index > 0 ? [{ name: 'moveUp', label: 'Mover contato para cima' }] : []),
            ...(index < fields.length - 1 ? [{ name: 'moveDown', label: 'Mover contato para baixo' }] : []),
          ];

          return (
            <Animated.View
              key={field.id}
              onLayout={(event) => registerRowHeight(index, event.nativeEvent.layout.height)}
              style={[
                styles.contact,
                styles.contactRow,
                !first && styles.contactSeparator,
                { borderColor: colors.border },
                first && [
                  styles.primaryContact,
                  { borderLeftColor: colors.blue, backgroundColor: colors.selected },
                ],
                isDragging
                  ? { zIndex: 10, elevation: 6, backgroundColor: colors.background, transform: [{ translateY: dragOffsetY }] }
                  : shiftY !== 0
                    ? { transform: [{ translateY: shiftY }] }
                    : undefined,
              ]}
            >
              <View
                {...getPanHandlers(index)}
                accessible
                accessibilityRole="button"
                accessibilityLabel={handleLabel}
                accessibilityHint="Arraste para cima ou para baixo para alterar a posição do contato"
                accessibilityState={{ disabled: !canReorder }}
                accessibilityActions={canReorder ? accessibilityActions : []}
                onAccessibilityAction={(event) => {
                  if (!canReorder) return;
                  if (event.nativeEvent.actionName === 'moveUp') handleMove(index, index - 1);
                  if (event.nativeEvent.actionName === 'moveDown') handleMove(index, index + 1);
                }}
                style={[styles.dragHandle, !canReorder && styles.disabled]}
              >
                <GripVertical size={20} color={first ? colors.blue : colors.muted} />
              </View>
              <View style={styles.contactBody}>
                <View style={styles.toolbar}>
                  <Text
                    style={[
                      first ? styles.primaryContactLabel : styles.contactLabel,
                      { color: first ? colors.text : colors.muted },
                    ]}
                  >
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
                      primary={first}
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
                      primary={first}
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
                        primary={first}
                        required
                      />
                    </View>
                  )}
                </View>
              </View>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}
