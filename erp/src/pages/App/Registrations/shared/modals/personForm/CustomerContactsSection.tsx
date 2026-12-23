import { useId } from 'react';
import { PatternFormat } from 'react-number-format';
import type { FieldErrors } from 'react-hook-form';
import {
  CUSTOMER_CONTACT_TYPES,
  type CustomerContact,
} from '../../../../../../../../shared-utils/people/customerContacts';
import { ConfirmCustomerPhone, PersonWhatsAppButton } from './PersonPhoneActions';

const labelClass = 'block text-xs font-semibold text-slate-600 dark:text-slate-300';
const inputClass = 'w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 aria-[invalid=true]:border-red-500 disabled:opacity-50';
const errorClass = 'mt-1 text-xs text-red-600 dark:text-red-400';

type ContactRow = CustomerContact & { rowId: number };

interface CustomerContactsSectionProps {
  contacts: ContactRow[];
  errors?: FieldErrors<{ contacts: CustomerContact[] }>['contacts'];
  noPhone: boolean;
  phoneConfirmed: boolean;
  phoneConfirmationError?: string;
  onConfirmPhone: (confirmed: boolean) => void;
  onToggleNoPhone: () => void;
  onAdd: () => void;
  onChange: (rowId: number, patch: Partial<CustomerContact>) => void;
  onRemove: (rowId: number) => void;
}

export function CustomerContactsSection({
  contacts,
  errors,
  noPhone,
  phoneConfirmed,
  phoneConfirmationError,
  onConfirmPhone,
  onToggleNoPhone,
  onAdd,
  onChange,
  onRemove,
}: CustomerContactsSectionProps) {
  const id = useId();

  return (
    <section className="space-y-2 md:col-span-2" aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-sm font-bold text-slate-800 dark:text-slate-100">Contatos</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={noPhone}
            onClick={onToggleNoPhone}
            className="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {noPhone ? 'S/ Telefone' : 'Não possui?'}
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-900/40 dark:text-blue-200"
          >
            <i className="bi bi-plus-lg mr-1" aria-hidden="true" />Novo
          </button>
        </div>
      </div>
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
        {contacts.map((contact, index) => {
          const first = index === 0;
          const disabled = first && noPhone;
          const hasName = contact.type === 'third_party' && !disabled;
          const canConfirm = first && !disabled && /\d/.test(contact.phone);
          const phoneError = errors?.[index]?.phone?.message;
          const nameError = errors?.[index]?.name?.message;
          const contactId = `${id}-${contact.rowId}`;

          return (
            <div
              key={contact.rowId}
              role="group"
              aria-label={first ? 'Contato principal' : `Contato ${index + 1}`}
              className="relative grid grid-cols-[minmax(7.25rem,1fr)_minmax(0,1fr)] items-start gap-2 p-2.5 sm:grid-cols-[minmax(0,1.7fr)_7.5rem_minmax(0,1fr)_2rem]"
            >
              <div className={`col-span-2 min-w-0 sm:col-span-1 ${first ? '' : 'pr-10 sm:pr-0'}`}>
                <label htmlFor={`${contactId}-phone`} className={labelClass}>
                  {first ? 'Telefone principal' : 'Telefone'}
                  {!disabled && <span aria-hidden="true" className="ml-1 text-red-600">*</span>}
                </label>
                <div className="mt-1 flex gap-1">
                  <PatternFormat
                    id={`${contactId}-phone`}
                    format="(##) #####-####"
                    inputMode="tel"
                    value={contact.phone}
                    onChange={(event) => onChange(contact.rowId, { phone: event.target.value })}
                    disabled={disabled}
                    aria-required={!disabled}
                    aria-invalid={Boolean(phoneError)}
                    aria-describedby={phoneError ? `${contactId}-phone-error` : undefined}
                    placeholder={disabled ? 'Sem telefone' : '(00) 00000-0000'}
                    className={`${inputClass} flex-1`}
                  />
                  {first && (
                    <>
                      <ConfirmCustomerPhone
                        enabled={canConfirm}
                        checked={canConfirm && phoneConfirmed}
                        error={phoneConfirmationError}
                        onChange={onConfirmPhone}
                      />
                      <PersonWhatsAppButton phone={contact.phone} disabled={disabled} />
                    </>
                  )}
                </div>
                {phoneError && <p id={`${contactId}-phone-error`} role="alert" className={errorClass}>{phoneError}</p>}
                {first && phoneConfirmationError && <p role="alert" className={errorClass}>{phoneConfirmationError}</p>}
              </div>
              <div className={hasName ? 'min-w-0' : 'col-span-2 min-w-0 sm:col-span-1'}>
                <label htmlFor={`${contactId}-type`} className={labelClass}>Tipo</label>
                <select
                  id={`${contactId}-type`}
                  value={contact.type}
                  disabled={disabled}
                  onChange={(event) => onChange(contact.rowId, {
                    type: event.target.value === 'third_party' ? 'third_party' : 'own',
                  })}
                  className={`mt-1 ${inputClass}`}
                >
                  {CUSTOMER_CONTACT_TYPES.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              {hasName && (
                <div className="min-w-0">
                  <label htmlFor={`${contactId}-name`} className={labelClass}>
                    Nome do contato<span aria-hidden="true" className="ml-1 text-red-600">*</span>
                  </label>
                  <input
                    id={`${contactId}-name`}
                    value={contact.name}
                    onChange={(event) => onChange(contact.rowId, { name: event.target.value })}
                    aria-required="true"
                    aria-invalid={Boolean(nameError)}
                    aria-describedby={nameError ? `${contactId}-name-error` : undefined}
                    className={`mt-1 ${inputClass}`}
                    autoComplete="off"
                  />
                  {nameError && <p id={`${contactId}-name-error`} role="alert" className={errorClass}>{nameError}</p>}
                </div>
              )}
              {!first && (
                <button
                  type="button"
                  onClick={() => onRemove(contact.rowId)}
                  aria-label={`Remover contato ${index + 1}`}
                  title="Remover contato"
                  className="absolute right-2.5 top-[1.85rem] h-9 w-8 rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 sm:static sm:col-start-4 sm:mt-5"
                >
                  <i className="bi bi-trash" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
