import { useCallback, useRef, useState } from 'react';
import type Person from '@/pages/types/person.type';
import {
  createCustomerContact,
  getCustomerContacts,
  type CustomerContact,
} from '../../../../../../../../shared-utils/people/customerContacts';

const getRows = (person?: Person | null) =>
  getCustomerContacts(person ?? undefined).map((contact, rowId) => ({ ...contact, rowId }));

export function usePersonContacts(person?: Person | null) {
  const [contacts, setContacts] = useState(() => getRows(person));
  const nextRowId = useRef(contacts.length);

  const resetContacts = useCallback((currentPerson?: Person | null) => {
    const rows = getRows(currentPerson);
    nextRowId.current = rows.length;
    setContacts(rows);
  }, []);

  const addContact = () => {
    const row = { ...createCustomerContact('third_party'), rowId: nextRowId.current++ };
    setContacts((current) => [...current, row]);
  };

  const changeContact = (rowId: number, patch: Partial<CustomerContact>) => {
    setContacts((current) => current.map((contact) =>
      contact.rowId === rowId ? { ...contact, ...patch } : contact
    ));
  };

  const removeContact = (rowId: number) => {
    setContacts((current) => current.filter((contact, index) => index === 0 || contact.rowId !== rowId));
  };

  const moveContact = useCallback((fromIndex: number, toIndex: number) => {
    setContacts((current) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= current.length ||
        toIndex >= current.length
      ) {
        return current;
      }
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  return { contacts, resetContacts, addContact, changeContact, removeContact, moveContact };
}
