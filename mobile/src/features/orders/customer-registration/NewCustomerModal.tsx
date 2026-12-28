import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView,
  Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { generateUuid } from '../../../../../shared-utils/ai-agent/agentOrderHelpers';
import { createCustomerContact } from '../../../../../shared-utils/people/customerContacts';
import type { PersonRequiredFields } from '../../../../../shared-utils/people/personDomainValidation';
import { formatRecipientTaxId } from '../../../../../shared-utils/recipientTaxId';
import { CustomerContactsFields } from './CustomerContactsFields';
import { CustomerChoiceField, CustomerTextField } from './CustomerFormFields';
import {
  buildCustomerInsert, createCustomerRegistrationSchema, fetchCustomerRequiredFields, saveNewCustomer,
  type CustomerRegistrationInput, type CustomerRegistrationValues,
} from './customerRegistrationService';
import { customerFormColors, customerFormStyles as styles } from './customerRegistrationStyles';

const defaultValues: CustomerRegistrationInput = {
  personType: 'PF',
  fullName: '',
  email: '',
  cpfCnpj: '',
  rgIe: '',
  ieIndicator: '9',
  marketingOrigin: '',
  noPhone: false,
  phoneConfirmed: false,
  contacts: [createCustomerContact('own')],
  noAddress: false,
  fullAddress: { state: 'PR' },
};

const PERSON_TYPES = [{ value: 'PF', label: 'Pessoa física' }, { value: 'PJ', label: 'Pessoa jurídica' }];
const MARKETING_ORIGINS = [{ value: 'organic', label: 'Loja física' }, { value: 'paid', label: 'Tráfego pago' }];
const TAX_INDICATORS = [
  { value: '9', label: 'Não contribuinte' },
  { value: '1', label: 'Contribuinte' },
  { value: '2', label: 'Isento' },
];
const ADDRESS_FIELDS = [
  { name: 'cep', label: 'CEP', keyboardType: 'numeric', maxLength: 8 },
  { name: 'street', label: 'Logradouro', required: true },
  { name: 'number', label: 'Número', keyboardType: 'numeric', required: true },
  { name: 'neighborhood', label: 'Bairro' },
  { name: 'city', label: 'Cidade', required: true },
  { name: 'state', label: 'UF', maxLength: 2 },
  { name: 'complement', label: 'Complemento' },
] as const;

export function NewCustomerModal({ dark, onClose }: { dark: boolean; onClose: () => void }) {
  const colors = customerFormColors(dark);
  const [requiredFields, setRequiredFields] = useState<PersonRequiredFields | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const [settingsAttempt, setSettingsAttempt] = useState(0);
  const [saveError, setSaveError] = useState('');
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [draggingContact, setDraggingContact] = useState(false);
  const pendingInsert = useRef<ReturnType<typeof buildCustomerInsert> | null>(null);
  const submitInFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCustomerRequiredFields(controller.signal).then(
      (fields) => { if (!controller.signal.aborted) setRequiredFields(fields); },
      () => { if (!controller.signal.aborted) setSettingsError(true); },
    );
    return () => controller.abort();
  }, [settingsAttempt]);

  const form = useForm<CustomerRegistrationInput, unknown, CustomerRegistrationValues>({
    defaultValues,
    resolver: zodResolver(createCustomerRegistrationSchema(requiredFields ?? {})),
  });
  const personType = useWatch({ control: form.control, name: 'personType' });
  const ieIndicator = useWatch({ control: form.control, name: 'ieIndicator' });
  const noAddress = Boolean(useWatch({ control: form.control, name: 'noAddress' }));
  const { isSubmitting, errors } = form.formState;
  const disabled = isSubmitting || awaitingConfirmation;
  const labels = requiredFields?.customer;
  const isCompany = personType === 'PJ';
  const close = () => { if (!submitInFlight.current) onClose(); };

  const submit = async () => {
    if (submitInFlight.current || !requiredFields) return;
    submitInFlight.current = true;
    setSaveError('');
    try {
      await form.handleSubmit(async (values) => {
        const insert = pendingInsert.current ?? buildCustomerInsert(generateUuid(), values);
        pendingInsert.current = insert;
        try {
          const { error, status } = await saveNewCustomer(insert);
          if (!error) {
            onClose();
            Alert.alert('Cliente criado', 'O cadastro já pode ser localizado no ERP.');
          } else if (status >= 400 && status < 500) {
            pendingInsert.current = null;
            setAwaitingConfirmation(false);
            setSaveError('O cadastro foi recusado. Confira os dados e suas permissões.');
          } else {
            setAwaitingConfirmation(true);
          }
        } catch {
          setAwaitingConfirmation(true);
        }
      }, () => { setSaveError('Confira os campos indicados no formulário.'); })();
    } finally {
      submitInFlight.current = false;
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.header, { borderColor: colors.border }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Novo cliente</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar formulário" disabled={isSubmitting} onPress={close} style={styles.action}>
              <X color={colors.text} size={23} />
            </TouchableOpacity>
          </View>
          {!requiredFields ? (
            <View style={styles.scroll}>
              {settingsError ? (
                <>
                  <Text accessibilityRole="alert" style={{ color: colors.error }}>Não foi possível carregar as regras do cadastro.</Text>
                  <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => {
                    setSettingsError(false);
                    setSettingsAttempt((attempt) => attempt + 1);
                  }}>
                    <Text style={{ color: colors.blue }}>Tentar novamente</Text>
                  </TouchableOpacity>
                </>
              ) : <ActivityIndicator color={colors.blue} accessibilityLabel="Carregando formulário" />}
            </View>
          ) : (
            <FormProvider {...form}>
              <ScrollView scrollEnabled={!draggingContact} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <CustomerChoiceField
                  name="personType" label="Pessoa" options={PERSON_TYPES} colors={colors} disabled={disabled}
                  onSelect={(type) => {
                    if (type !== personType) {
                      form.setValue('ieIndicator', '9');
                      form.setValue('rgIe', '');
                      form.clearErrors(['ieIndicator', 'rgIe']);
                    }
                  }}
                />
                <CustomerTextField
                  name="fullName" label={isCompany ? 'Razão social' : 'Nome completo'} colors={colors}
                  autoCapitalize="words" required disabled={disabled}
                />
                <CustomerTextField
                  name="cpfCnpj" label={isCompany ? 'CNPJ' : 'CPF'} colors={colors}
                  format={(value) => formatRecipientTaxId(value, personType)}
                  keyboardType={isCompany ? 'default' : 'numeric'} required={labels?.cpfCnpj} disabled={disabled}
                />
                {isCompany && (
                  <CustomerChoiceField name="ieIndicator" label="Indicador de ICMS" options={TAX_INDICATORS} colors={colors} disabled={disabled} />
                )}
                <CustomerTextField name="rgIe" label={isCompany ? 'Inscrição estadual' : 'RG'} colors={colors} required={labels?.rgIe || ieIndicator === '1'} disabled={disabled} />
                <CustomerChoiceField name="marketingOrigin" label="Origem do cliente" options={MARKETING_ORIGINS} colors={colors} required disabled={disabled} />
                <CustomerContactsFields colors={colors} disabled={disabled} onDragStateChange={setDraggingContact} />
                <CustomerTextField name="email" label="E-mail" colors={colors} keyboardType="email-address" autoCapitalize="none" required={labels?.email} disabled={disabled} />
                <View style={styles.toolbar}>
                  <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }]}>Endereço</Text>
                  <TouchableOpacity
                    accessibilityRole="checkbox" accessibilityLabel="Não informar endereço"
                    accessibilityState={{ checked: noAddress, disabled }} disabled={disabled}
                    onPress={() => {
                      form.setValue('noAddress', !noAddress);
                      form.clearErrors('fullAddress');
                    }}
                    style={styles.action}
                  >
                    <Text style={{ color: colors.blue }}>{noAddress ? 'S/ Endereço' : 'Não informar'}</Text>
                  </TouchableOpacity>
                </View>
                {!noAddress && ADDRESS_FIELDS.map(({ name, label, ...props }) => (
                  <CustomerTextField key={name} name={`fullAddress.${name}`} label={label} {...props} colors={colors} disabled={disabled} />
                ))}
                {typeof errors.fullAddress?.message === 'string' && (
                  <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>{errors.fullAddress.message}</Text>
                )}
              </ScrollView>
              <View style={[styles.footer, { borderColor: colors.border }]}>
                {(saveError || awaitingConfirmation) && (
                  <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                    {saveError || 'A gravação ainda não foi confirmada. Tente novamente para confirmar o mesmo cadastro.'}
                  </Text>
                )}
                <TouchableOpacity accessibilityRole="button" disabled={isSubmitting} onPress={() => void submit()} style={[styles.submit, isSubmitting && styles.disabled]}>
                  <Text style={styles.submitText}>
                    {isSubmitting ? 'Criando…' : awaitingConfirmation ? 'Confirmar gravação' : 'Criar cliente'}
                  </Text>
                </TouchableOpacity>
              </View>
            </FormProvider>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
