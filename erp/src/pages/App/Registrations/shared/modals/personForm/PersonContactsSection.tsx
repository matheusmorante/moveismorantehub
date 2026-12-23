import React, { useId } from 'react';
import type Person from '@/pages/types/person.type';
import { PatternFormat } from 'react-number-format';
import { PersonWhatsAppButton } from './PersonPhoneActions';

interface PersonContactsSectionProps {
  formData: Partial<Person>;
  setFormData: React.Dispatch<React.SetStateAction<Partial<Person>>>;
  isEmployee: boolean;
  person?: Person | null;
  collectionName: string;
  settings: { requiredFields: { customer?: { email?: boolean } } };
  handleEmployeeEmailBlur: () => Promise<void>;
}

const labelClass = 'text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500';
const inputClass = 'w-full rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm font-bold outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100';

export const PersonContactsSection: React.FC<PersonContactsSectionProps> = ({
  formData,
  setFormData,
  isEmployee,
  person,
  collectionName,
  settings,
  handleEmployeeEmailBlur,
}) => {
  const id = useId();
  const isCustomer = collectionName === 'customers';

  return (
    <>
      {!isCustomer && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-phone`} className={labelClass}>Telefone</label>
          <div className="flex gap-2">
            <PatternFormat
              id={`${id}-phone`}
              format="(##) #####-####"
              value={formData.phone || ''}
              onChange={(event) => {
                const phone = event.target.value;
                setFormData((current) => ({ ...current, phone }));
              }}
              disabled={formData.noPhone}
              className={`${inputClass} min-w-0 flex-1 disabled:opacity-50`}
              placeholder={formData.noPhone ? 'NÃO POSSUI TELEFONE' : '(00) 00000-0000'}
            />
            {!isEmployee && <PersonWhatsAppButton phone={formData.phone ?? ''} disabled={formData.noPhone} />}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 md:col-span-2">
        <label htmlFor={`${id}-email`} className={labelClass}>
          E-mail{' '}
          {isEmployee ||
          (collectionName !== 'suppliers' && settings.requiredFields.customer?.email) ? (
            <span className="text-red-500">*</span>
          ) : null}
        </label>
        <input
          id={`${id}-email`}
          type="email"
          value={formData.email || ''}
          onChange={(event) => {
            const email = event.target.value;
            setFormData((current) => ({ ...current, email }));
          }}
          onBlur={() => void handleEmployeeEmailBlur()}
          disabled={isEmployee && !!person}
          readOnly={isEmployee && !!person}
          className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-60`}
          placeholder="exemplo@email.com"
        />
        {isEmployee && person && (
          <span className="text-[10px] font-medium text-slate-400">
            O e-mail do colaborador está vinculado à conta de acesso e não pode ser alterado.
          </span>
        )}
      </div>
    </>
  );
};
