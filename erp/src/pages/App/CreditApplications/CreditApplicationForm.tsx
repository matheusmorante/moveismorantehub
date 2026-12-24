import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import CurrencyInput from '@/components/inputs/CurrencyInput';
import {
  BANK_OPTIONS,
  creditApplicationSchema,
  creditApplicationValues,
  DOCUMENT_TYPE_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_NATURE_OPTIONS,
  isSalariedEmployment,
  MARITAL_STATUS_OPTIONS,
  OCCUPATION_OPTIONS,
  RESIDENCE_STATUS_OPTIONS,
  SEX_OPTIONS,
  STATES,
  type CreditApplicationRecord,
  type CreditApplicationValues,
} from './creditApplicationModel';
import { saveCreditApplication } from './creditApplicationService';

type TextField = Exclude<keyof CreditApplicationValues, 'income' | 'has_bank_account'>;
type Field = { name: TextField; label: string; required?: boolean; type?: string; options?: readonly string[]; placeholder?: string; wide?: boolean; autoComplete?: string };
const stateOptions: readonly string[] = STATES;
const sections: { title: string; fields: Field[] }[] = [
  { title: 'Dados pessoais', fields: [
    { name: 'full_name', label: 'Nome completo', required: true, wide: true, autoComplete: 'name' },
    { name: 'document_type', label: 'Tipo de documento', required: true, options: DOCUMENT_TYPE_OPTIONS },
    { name: 'rg', label: 'Número do documento', required: true },
    { name: 'birth_date', label: 'Data de nascimento', required: true, type: 'date', autoComplete: 'bday' },
    { name: 'birth_uf', label: 'UF de nascimento', required: true, options: stateOptions },
    { name: 'rg_uf', label: 'UF do documento', required: true, options: stateOptions },
    { name: 'mother_name', label: 'Nome completo da mãe', required: true, wide: true },
    { name: 'sex', label: 'Sexo', required: true, options: SEX_OPTIONS },
    { name: 'marital_status', label: 'Estado civil', required: true, options: MARITAL_STATUS_OPTIONS },
    { name: 'education_level', label: 'Escolaridade', required: true, options: EDUCATION_LEVEL_OPTIONS },
  ] },
  { title: 'Endereço', fields: [
    { name: 'postcode', label: 'CEP', required: true, placeholder: '00000-000', autoComplete: 'postal-code' },
    { name: 'street', label: 'Rua ou avenida', required: true, wide: true, autoComplete: 'address-line1' },
    { name: 'address_number', label: 'Número', required: true, placeholder: 'Número ou S/N' },
    { name: 'neighborhood', label: 'Bairro', required: true },
    { name: 'city', label: 'Cidade', required: true, autoComplete: 'address-level2' },
    { name: 'address_uf', label: 'UF', required: true, options: stateOptions, autoComplete: 'address-level1' },
    { name: 'complement', label: 'Complemento', required: true, placeholder: 'Ex.: apartamento ou sem complemento', wide: true },
    { name: 'residence_status', label: 'Situação residencial', required: true, options: RESIDENCE_STATUS_OPTIONS },
  ] },
  { title: 'Comercial', fields: [
    { name: 'employment_status', label: 'Natureza da ocupação', required: true, options: EMPLOYMENT_NATURE_OPTIONS },
    { name: 'occupation', label: 'Cargo', options: OCCUPATION_OPTIONS },
    { name: 'company_name', label: 'Nome da empresa', wide: true },
    { name: 'service_time', label: 'Tempo de serviço', placeholder: 'Ex.: 2 anos e 6 meses' },
    { name: 'commercial_phone', label: 'Telefone comercial', type: 'tel', placeholder: '(00) 0000-0000' },
  ] },
];

const inputClass = 'w-full rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-2.5 text-base text-slate-800 outline-none transition-colors focus:border-blue-600 dark:border-slate-600 dark:text-slate-100';
const labelClass = 'block text-xs font-bold text-slate-600 dark:text-slate-300';

export function CreditApplicationForm({ record, onClose, onSaved, publicForm = false, readOnly = false }: {
  record?: CreditApplicationRecord; onClose?: () => void; onSaved: () => void; publicForm?: boolean; readOnly?: boolean;
}) {
  const uid = useId();
  const [errorMessage, setErrorMessage] = useState('');
  const { register, handleSubmit, control, watch, formState: { errors, isSubmitting } } = useForm<CreditApplicationValues>({
    resolver: zodResolver(creditApplicationSchema), defaultValues: creditApplicationValues(record),
  });
  const isSalaried = isSalariedEmployment(watch('employment_status'));
  const hasBankAccount = watch('has_bank_account') === 'sim';
  const salariedFields = new Set<TextField>(['occupation', 'company_name', 'service_time', 'commercial_phone']);

  const submit = handleSubmit(async (values) => {
    setErrorMessage('');
    try {
      await saveCreditApplication(values, record?.id);
      onSaved();
    } catch {
      setErrorMessage('Não foi possível salvar a ficha. Confira sua conexão e tente novamente.');
    }
  });

  return <div className="flex h-full max-h-full w-full flex-col overflow-hidden bg-white shadow-2xl dark:bg-slate-900 sm:max-h-[92vh] sm:max-w-3xl sm:rounded-3xl">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 dark:border-slate-800 sm:px-8">
      <div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">Cadastro de cliente</p>
        <h1 className="mt-1 text-xl font-black text-slate-800 dark:text-white">{readOnly ? 'Ficha de crediário' : record ? 'Editar ficha de crediário' : 'Ficha de crediário'}</h1>
        {!readOnly && <p className="mt-1 text-sm text-slate-500">Preencha os dados abaixo. Os campos com <span className="font-bold text-red-500">*</span> são obrigatórios.</p>}
      </div>
      {onClose && <button type="button" onClick={onClose} aria-label="Fechar formulário" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><i className="bi bi-x-lg" /></button>}
    </header>
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <fieldset disabled={readOnly} className="min-h-0 flex-1 space-y-8 overflow-y-auto px-5 py-6 sm:px-8">
        {sections.map((section) => <section key={section.title}>
          <h2 className="mb-4 text-sm font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">{section.title}</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            {section.fields.map((field) => {
              const isConditionalField = salariedFields.has(field.name);
              if (isConditionalField && !isSalaried) return null;
              const isRequired = Boolean(field.required || isConditionalField);
              const error = errors[field.name]?.message;
              const id = `${uid}-${field.name}`;
              return <div key={field.name} className={field.wide ? 'sm:col-span-2' : ''}>
                <label className={labelClass} htmlFor={id}>{field.label}{isRequired && <span className="ml-1 text-red-500" aria-hidden="true">*</span>}</label>
                {field.options ? <select id={id} {...register(field.name)} aria-required={isRequired} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} autoComplete={field.autoComplete} className={inputClass}>
                  <option value="">Selecione</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select> : <input id={id} type={field.type || 'text'} {...register(field.name)} aria-required={isRequired} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} placeholder={field.placeholder} autoComplete={field.autoComplete} className={inputClass} />}
                {error && <p id={`${id}-error`} className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
              </div>;
            })}
            {section.title === 'Comercial' && <div>
              <label htmlFor={`${uid}-income`} className={labelClass}>Valor da renda (R$)<span className="ml-1 text-red-500" aria-hidden="true">*</span></label>
              <Controller name="income" control={control} render={({ field }) => <CurrencyInput id={`${uid}-income`} value={field.value} onChangeValue={field.onChange} onBlur={field.onBlur} className={inputClass} showBadge={false} required />} />
              {errors.income?.message && <p id={`${uid}-income-error`} className="mt-1 text-xs text-red-600" role="alert">{errors.income.message}</p>}
            </div>}
          </div>
        </section>)}
        <section><h2 className="mb-4 text-sm font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">Dados bancários</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <fieldset aria-required={true} aria-invalid={!!errors.has_bank_account} aria-describedby={errors.has_bank_account ? `${uid}-bank-account-error` : undefined}>
              <legend className={labelClass}>Possui conta corrente?<span className="ml-1 text-red-500" aria-hidden="true">*</span></legend>
              <div className="mt-2.5 flex items-center gap-6">
                <label className="inline-flex cursor-pointer items-center gap-2 text-base text-slate-800 dark:text-slate-100">
                  <input type="radio" value="sim" {...register('has_bank_account')} className="h-4 w-4 accent-blue-600" />
                  <span>Sim</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-base text-slate-800 dark:text-slate-100">
                  <input type="radio" value="nao" {...register('has_bank_account')} className="h-4 w-4 accent-blue-600" />
                  <span>Não</span>
                </label>
              </div>
              {errors.has_bank_account?.message && <p id={`${uid}-bank-account-error`} className="mt-1 text-xs text-red-600" role="alert">{errors.has_bank_account.message}</p>}
            </fieldset>
            {hasBankAccount && <>
              <div>
                <label htmlFor={`${uid}-bank`} className={labelClass}>Banco<span className="ml-1 text-red-500" aria-hidden="true">*</span></label>
                <select id={`${uid}-bank`} {...register('bank_name')} aria-required={true} aria-invalid={!!errors.bank_name} aria-describedby={errors.bank_name ? `${uid}-bank-error` : undefined} className={inputClass}>
                  <option value="">Selecione</option>
                  {BANK_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
                {errors.bank_name?.message && <p id={`${uid}-bank-error`} className="mt-1 text-xs text-red-600" role="alert">{errors.bank_name.message}</p>}
              </div>
              <div>
                <label htmlFor={`${uid}-branch`} className={labelClass}>Agência<span className="ml-1 text-red-500" aria-hidden="true">*</span></label>
                <input id={`${uid}-branch`} {...register('bank_branch')} aria-required={true} aria-invalid={!!errors.bank_branch} aria-describedby={errors.bank_branch ? `${uid}-branch-error` : undefined} className={inputClass} />
                {errors.bank_branch?.message && <p id={`${uid}-branch-error`} className="mt-1 text-xs text-red-600" role="alert">{errors.bank_branch.message}</p>}
              </div>
            </>}
          </div>
        </section>
        {errorMessage && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p>}
      </fieldset>
      <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:px-8">
        {onClose && <button type="button" onClick={onClose} className="rounded-xl px-5 py-3 text-sm font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">{readOnly ? 'Fechar' : 'Cancelar'}</button>}
        {!readOnly && <button type="submit" disabled={isSubmitting} className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">{isSubmitting ? 'Enviando...' : publicForm ? 'Enviar ficha' : 'Salvar ficha'}</button>}
      </footer>
    </form>
  </div>;
}
