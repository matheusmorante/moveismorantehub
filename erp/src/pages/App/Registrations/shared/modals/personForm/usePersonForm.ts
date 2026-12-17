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

  const [formData, setFormData] = useState<Partial<Person>>(() =>
    createInitialPersonState(collectionName, person, title)
  );
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const previousPhoneRef = useRef(normalizePhoneForConfirmation(formData.phone));

  const [settings] = useState(getSettings());
  const form = useZodForm(
    createPersonFormSchema(collectionName, settings.requiredFields, {
      requirePhoneConfirmation: true,
    }),
    { ...formData, phoneConfirmed }
  );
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
    setPhoneConfirmed(false);
    form.clearErrors('phoneConfirmed');
  }, [person, isOpen, collectionName, title, form.clearErrors]);

  // Altera o número -> exige nova conferência no check
  useEffect(() => {
    const normalizedPhone = normalizePhoneForConfirmation(formData.phone);
    if (previousPhoneRef.current !== normalizedPhone) {
      previousPhoneRef.current = normalizedPhone;
      setPhoneConfirmed(false);
      form.clearErrors('phoneConfirmed');
    }
  }, [formData.phone, form.clearErrors]);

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

  // Sub-hook: Additional contacts list management
  const {
    addAdditionalContact,
    removeAdditionalContact,
    updateAdditionalContact,
  } = usePersonContacts({
    formData,
    setFormData,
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
    formData,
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
      form.clearErrors('phoneConfirmed');
    }
  };

  const handleToggleNoPhone = () => {
    setFormData((prev) => {
      const nextNoPhone = !prev.noPhone;
      return {
        ...prev,
        noPhone: nextNoPhone,
        phone: nextNoPhone ? '' : prev.phone,
      };
    });
    setPhoneConfirmed(false);
    form.clearErrors('phoneConfirmed');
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
    addAdditionalContact,
    removeAdditionalContact,
    updateAdditionalContact,
    handleSubmit,
  };
};
