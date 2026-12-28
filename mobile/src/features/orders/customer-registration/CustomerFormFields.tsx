import { Text, TouchableOpacity, View, type TextInputProps } from 'react-native';
import { Controller, useFormContext, type FieldPath } from 'react-hook-form';
import { FormTextInput } from '../../../components/shared/FormTextInput';
import type { CustomerRegistrationInput } from './customerRegistrationService';
import { customerFormStyles as styles, type CustomerFormColors } from './customerRegistrationStyles';

interface FieldProps {
  name: FieldPath<CustomerRegistrationInput>;
  label: string;
  colors: CustomerFormColors;
  disabled?: boolean;
  required?: boolean;
  primary?: boolean;
}

export function CustomerTextField({
  name, label, colors, disabled, required, primary, format, onEdit, accessibilityLabel, ...inputProps
}: FieldProps & Pick<TextInputProps, 'keyboardType' | 'autoCapitalize' | 'placeholder' | 'maxLength' | 'accessibilityLabel'> & {
  format?: (value: string) => string;
  onEdit?: () => void;
}) {
  const { control } = useFormContext<CustomerRegistrationInput>();

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <View style={styles.field}>
          <Text style={[styles.label, primary && styles.primaryLabel, { color: primary ? colors.text : colors.muted }]}>
            {label}{required && <Text style={{ color: colors.error }}> *</Text>}
          </Text>
          <FormTextInput
            {...inputProps}
            ref={field.ref}
            accessibilityLabel={accessibilityLabel ?? label}
            editable={!disabled}
            value={typeof field.value === 'string' ? field.value : ''}
            onBlur={field.onBlur}
            onChangeText={(value) => {
              field.onChange(format ? format(value) : value);
              onEdit?.();
            }}
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              primary && styles.primaryInput,
              { color: colors.text, borderColor: fieldState.invalid ? colors.error : colors.border },
            ]}
          />
          {fieldState.error?.message && (
            <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
              {fieldState.error.message}
            </Text>
          )}
        </View>
      )}
    />
  );
}

export function CustomerChoiceField({
  name, label, colors, disabled, options, required, primary, prefix, onSelect,
}: FieldProps & {
  options: readonly { value: string; label: string }[];
  prefix?: string;
  onSelect?: (value: string) => void;
}) {
  const { control } = useFormContext<CustomerRegistrationInput>();

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <View style={styles.field}>
          <Text style={[styles.label, primary && styles.primaryLabel, { color: primary ? colors.text : colors.muted }]}>
            {label}{required && <Text style={{ color: colors.error }}> *</Text>}
          </Text>
          <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={prefix ?? label}>
            {options.map((option) => {
              const checked = field.value === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  accessibilityLabel={prefix ? `${prefix}, ${option.label}` : option.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked, disabled }}
                  disabled={disabled}
                  onPress={() => {
                    field.onChange(option.value);
                    onSelect?.(option.value);
                  }}
                  style={[styles.choice, {
                    borderColor: checked ? colors.blue : colors.border,
                    backgroundColor: checked ? colors.selected : colors.background,
                  }]}
                >
                  <Text style={{ color: checked ? colors.blue : colors.text, fontWeight: primary ? '700' : '400' }}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {fieldState.error?.message && (
            <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
              {fieldState.error.message}
            </Text>
          )}
        </View>
      )}
    />
  );
}
