import { useState, useEffect, useRef } from 'react';
import Person from '@/pages/types/person.type';
import { getSettings } from '@/pages/utils/settingsService';
import { createPersonFormSchema } from '@/pages/utils/personService/personFormValidation';
import { useZodForm } from '@/hooks/useZodForm';
import { setTestArtifactMode } from '../../../../../../../../shared-utils/testing/testArtifactContext';
import { readTestArtifactIdentity } from '../../../../../../../../shared-utils/testing/testArtifactPolicy';

import { createInitialPersonState } from './personFormState';
import { usePersonAddress } from './usePersonAddress';
import { usePersonContacts } from './usePersonContacts';
import { useEmployeeRoles, EMPLOYEE_ROLES } from './useEmployeeRoles';
import { usePersonSubmit } from './usePersonSubmit';

export { EMPLOYEE_ROLES };

export interface UsePersonFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (person: Person) => void;
  person?: Person | null;
  collectionName: string;
  title: string;
  canManageAccessRoles?: boolean;
  canMarkTestArtifact?: boolean;
}

const normalizePhoneForConfirmation = (phone?: string | null): string =>
  (phone ?? '').replace(/[()\-\s_]/g, '').trim();

export const usePersonForm = ({
  isOpen,
  onClose,
  onSuccess,
  person,
  collectionName,
  title,
  canManageAccessRoles = false,
  canMarkTestArtifact = false,
}: UsePersonFormProps) => {
  const isEmployee = collectionName === 'employees';
  const isCustomer = collectionName === 'customers';

  const [formData, setFormData] = useState<Partial<Person>>(() =>
    createInitialPersonState(collectionName, person, title)
  );
  const { contacts, resetContacts, addContact, changeContact, removeContact, moveContact } = usePersonContacts(person);
  const primaryPhone = isCustomer ? contacts[0].phone : formData.phone;
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const previousPhoneRef = useRef(normalizePhoneForConfirmation(primaryPhone));

  const [settings] = useState(getSettings());
  const form = useZodForm(
    createPersonFormSchema(collectionName, settings.requiredFields, {
      requirePhoneConfirmation: true,
      useCustomerContactList: isCustomer,
    }),
    { ...formData, contacts: isCustomer ? contacts : undefined, phoneConfirmed }
  );
  const { clearErrors } = form;
  const phoneConfirmationError =
    typeof form.formState.errors.phoneConfirmed?.message === 'string'
      ? form.formState.errors.phoneConfirmed.message
      : undefined;

  const isTestArtifact = Boolean(readTestArtifactIdentity(formData));

  // Reset/sync form state when modal opens or person changes
  useEffect(() => {
    const nextState = createInitialPersonState(collectionName, person, title);
    previousPhoneRef.current = normalizePhoneForConfirmation(nextState.phone);
    setFormData(nextState);
    resetContacts(person);
    setPhoneConfirmed(false);
    clearErrors(['contacts', 'phoneConfirmed']);
  }, [person, isOpen, collectionName, title, clearErrors, resetContacts]);

  // Altera o número -> exige nova conferência no check
  useEffect(() => {
    const normalizedPhone = normalizePhoneForConfirmation(primaryPhone);
    if (previousPhoneRef.current !== normalizedPhone) {
      previousPhoneRef.current = normalizedPhone;
      setPhoneConfirmed(false);
      clearErrors('phoneConfirmed');
    }
  }, [primaryPhone, clearErrors]);

  // Sub-hook: Address handling & CEP lookup
  const {
    isAddressOpen,
    setIsAddressOpen,
    handleAddressChange,
    handleCepBlur,
    routeUrl,
  } = usePersonAddress({
    formData,
    setFormData,
    isEmployee,
    person,
  });

  // Sub-hook: Employee role management and email blur sync
  const { toggleEmployeeRole, handleEmployeeEmailBlur } = useEmployeeRoles({
    formData,
    setFormData,
    isEmployee,
    person,
  });

  // Sub-hook: Submission pipeline using Strategy Pattern
  const { loading, handleSubmit } = usePersonSubmit({
    form,
    formData: isCustomer ? { ...formData, contacts } : formData,
    phoneConfirmed,
    collectionName,
    person,
    isTestArtifact,
    canManageAccessRoles,
    onSuccess,
    onClose,
  });

  const handlePhoneConfirmedChange = (confirmed: boolean) => {
    setPhoneConfirmed(confirmed);
    if (confirmed) {
      clearErrors('phoneConfirmed');
    }
  };

  const handleToggleNoPhone = () => {
    if (!formData.noPhone && isCustomer) {
      changeContact(contacts[0].rowId, { phone: '' });
    }
    setFormData((prev) => {
      const nextNoPhone = !prev.noPhone;
      return {
        ...prev,
        noPhone: nextNoPhone,
        phone: nextNoPhone ? '' : prev.phone,
      };
    });
    setPhoneConfirmed(false);
    clearErrors(['contacts.0', 'phoneConfirmed']);
  };

  const handleMoveContact = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= contacts.length ||
      toIndex >= contacts.length
    ) {
      return;
    }
    moveContact(fromIndex, toIndex);
    if (fromIndex === 0 || toIndex === 0) {
      if (formData.noPhone) {
        setFormData((prev) => ({ ...prev, noPhone: false }));
      }
      setPhoneConfirmed(false);
      clearErrors('phoneConfirmed');
    }
    clearErrors('contacts');
  };

  const setIsTestArtifact = (enabled: boolean) => {
    if (!canMarkTestArtifact || person || collectionName !== 'customers') return;
    setFormData((prev) => setTestArtifactMode(prev, 'fullAddress', enabled));
  };

  return {
    form,
    formData,
    setFormData,
    phoneConfirmed,
    phoneConfirmationError,
    handlePhoneConfirmedChange,
    handleToggleNoPhone,
    isTestArtifact,
    setIsTestArtifact,
    canMarkTestArtifact: canMarkTestArtifact && !person && collectionName === 'customers',
    loading,
    settings,
    isEmployee,
    isAddressOpen,
    setIsAddressOpen,
    routeUrl,
    toggleEmployeeRole,
    handleEmployeeEmailBlur,
    handleAddressChange,
    handleCepBlur,
    contacts,
    addContact,
    changeContact,
    removeContact,
    moveContact: handleMoveContact,
    handleSubmit,
  };
};
