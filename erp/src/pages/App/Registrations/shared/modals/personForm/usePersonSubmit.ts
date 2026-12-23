import React, { useState } from 'react';
import { toast } from 'react-toastify';
import Person from '@/pages/types/person.type';
import { savePerson } from '@/pages/utils/personService';
import { capitalizePerson } from '@/pages/utils/shared/formatters';
import { flattenFormErrors, type useZodForm } from '@/hooks/useZodForm';
import type { createPersonFormSchema } from '@/pages/utils/personService/personFormValidation';
import {
  splitCustomerContacts,
  type CustomerContact,
} from '../../../../../../../../shared-utils/people/customerContacts';
import { getPersonCollectionStrategy } from './personSubmitStrategy';

type PersonFormValues = Partial<Person> & { contacts?: CustomerContact[] };
type PersonResolverForm = ReturnType<typeof useZodForm<ReturnType<typeof createPersonFormSchema>>>;

export interface UsePersonSubmitProps {
  form: Pick<PersonResolverForm, 'validateAndRun'>;
  formData: PersonFormValues;
  phoneConfirmed?: boolean;
  collectionName: string;
  person?: Person | null;
  isTestArtifact: boolean;
  canManageAccessRoles: boolean;
  onSuccess?: (person: Person) => void;
  onClose: () => void;
}

export const usePersonSubmit = ({
  form,
  formData,
  phoneConfirmed = false,
  collectionName,
  person,
  isTestArtifact,
  canManageAccessRoles,
  onSuccess,
  onClose,
}: UsePersonSubmitProps) => {
  const [loading, setLoading] = useState(false);
  const strategy = getPersonCollectionStrategy(collectionName);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    return form.validateAndRun(
      { ...formData, phoneConfirmed },
      async (validatedData) => {
        setLoading(true);
        try {
          const { phoneConfirmed: _discardPhoneConfirmation, contacts, ...personData } = validatedData;
          const validatedPersonData = (contacts && collectionName === 'customers'
            ? { ...personData, ...splitCustomerContacts(contacts, personData.noPhone) }
            : personData) as Partial<Person>;
          const isValidPreSubmit = await strategy.validatePreSubmit(
            validatedPersonData,
            person?.id
          );
          if (!isValidPreSubmit) return;

          if (!person) {
            const canProceed = await strategy.checkDuplicates(
              validatedPersonData,
              collectionName
            );
            if (!canProceed) return;
          }

          const capitalized = capitalizePerson({
            ...validatedPersonData,
            isDraft: false,
          } as Person);

          const dataToSave = strategy.prepareData(capitalized);
          const isNew = !person;
          const saveOptions = strategy.getSaveOptions(isNew, isTestArtifact);

          const savedPerson = saveOptions
            ? await savePerson(
                dataToSave.type || collectionName,
                dataToSave,
                saveOptions
              )
            : await savePerson(dataToSave.type || collectionName, dataToSave);

          await strategy.afterSave(
            savedPerson,
            person,
            canManageAccessRoles
          );

          toast.success(person ? 'Atualizado com sucesso!' : 'Criado com sucesso!');
          if (onSuccess) onSuccess(savedPerson);
          onClose();
        } catch (error) {
          toast.error('Erro ao salvar.');
          console.error(error);
        } finally {
          setLoading(false);
        }
      },
      (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
    );
  };

  return {
    loading,
    handleSubmit,
  };
};
