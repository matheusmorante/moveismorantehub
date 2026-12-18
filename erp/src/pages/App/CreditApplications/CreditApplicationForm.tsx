import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import CurrencyInput from '@/components/inputs/CurrencyInput';
import { creditApplicationSchema, creditApplicationValues, STATES, type CreditApplicationRecord, type CreditApplicationValues } from './creditApplicationModel';
import { saveCreditApplication } from './creditApplicationService';

type TextField = Exclude<keyof CreditApplicationValues, 'income' | 'has_bank_account'>;
type Field = { name: TextField; label: string; required?: boolean; type?: string; options?: readonly string[]; placeholder?: string; wide?: boolean; autoComplete?: string };
const stateOptions: readonly string[] = STATES;
const sections: { title: string; fields: Field[] }[] = [
  { title: 'Dados pessoais', fields: [
    { name: 'full_name', label: 'Nome completo', required: true, wide: true, autoComplete: 'name' },
    { name: 'cpf', label: 'CPF', placeholder: 'Somente números' },
    { name: 'rg', label: 'RG', required: true },
    { name: 'birth_date', label: 'Data de nascimento', required: true, type: 'date', autoComplete: 'bday' },
    { name: 'birth_uf', label: 'UF de nascimento', required: true, options: stateOptions },
    { name: 'rg_uf', label: 'UF de emissão do RG', required: true, options: stateOptions },
    { name: 'mother_name', label: 'Nome completo da mãe', required: true, wide: true },
    { name: 'sex', label: 'Sexo', required: true, options: ['Feminino', 'Masculino', 'Outro', 'Prefiro não informar'] },
    { name: 'marital_status', label: 'Estado civil', options: ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)', 'Outro'] },
    { name: 'education_level', label: 'Nível de escolaridade', options: ['Fundamental incompleto', 'Fundamental completo', 'Médio incompleto', 'Médio completo', 'Superior incompleto', 'Superior completo', 'Pós-graduação', 'Outro'] },
  ] },
  { title: 'Endereço', fields: [
    { name: 'postcode', label: 'CEP', required: true, placeholder: '00000-000', autoComplete: 'postal-code' },
    { name: 'street', label: 'Rua ou avenida', required: true, wide: true, autoComplete: 'address-line1' },
    { name: 'address_number', label: 'Número', required: true, placeholder: 'Número ou S/N' },
    { name: 'neighborhood', label: 'Bairro', required: true },
    { name: 'city', label: 'Cidade', required: true, autoComplete: 'address-level2' },
    { name: 'address_uf', label: 'UF', required: true, options: stateOptions, autoComplete: 'address-level1' },
    { name: 'complement', label: 'Complemento', required: true, placeholder: 'Ex.: apartamento ou sem complemento', wide: true },
    { name: 'residence_status', label: 'Situação residencial', options: ['Alugado', 'Financiado', 'Próprio financiado', 'Próprio quitado', 'Cedido', 'Outro'] },
  ] },
  { title: 'Contatos', fields: [
    { name: 'phone_1', label: 'Telefone 1', type: 'tel', autoComplete: 'tel' },
    { name: 'phone_1_owner', label: 'Responsável pela linha 1' },
    { name: 'phone_2', label: 'Telefone 2', type: 'tel' },
    { name: 'phone_2_owner', label: 'Responsável pela linha 2' },
  ] },
  { title: 'Trabalho e renda', fields: [
    { name: 'employment_status', label: 'Situação empregatícia', options: ['Empregado(a)', 'Autônomo(a)', 'Empresário(a)', 'Aposentado(a)', 'Pensionista', 'Desempregado(a)', 'Outro'] },
    { name: 'occupation', label: 'Função', required: true, placeholder: 'Informe a função ou não se aplica' },
    { name: 'company_name', label: 'Nome da empresa', wide: true },
  ] },
];

const inputClass = 'w-full rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-2.5 text-base text-slate-800 outline-none transition-colors focus:border-blue-600 dark:border-slate-600 dark:text-slate-100';
const labelClass = 'block text-xs font-bold text-slate-600 dark:text-slate-300';

export function CreditApplicationForm({ record, onClose, onSaved, publicForm = false, readOnly = false }: {
  record?: CreditApplicationRecord; onClose?: () => void; onSaved: () => void; publicForm?: boolean; readOnly?: boolean;
}) {
  const uid = useId();
  const [errorMessage, setErrorMessage] = useState('');
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<CreditApplicationValues>({
    resolver: zodResolver(creditApplicationSchema), defaultValues: creditApplicationValues(record),
  });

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
              const error = errors[field.name]?.message;
              const id = `${uid}-${field.name}`;
              return <div key={field.name} className={field.wide ? 'sm:col-span-2' : ''}>
                <label className={labelClass} htmlFor={id}>{field.label}{field.required && <span className="ml-1 text-red-500" aria-hidden="true">*</span>}</label>
                {field.options ? <select id={id} {...register(field.name)} aria-required={field.required} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} autoComplete={field.autoComplete} className={inputClass}>
                  <option value="">Selecione</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select> : <input id={id} type={field.type || 'text'} {...register(field.name)} aria-required={field.required} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} placeholder={field.placeholder} autoComplete={field.autoComplete} className={inputClass} />}
                {error && <p id={`${id}-error`} className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
              </div>;
            })}
            {section.title === 'Trabalho e renda' && <div>
              <label htmlFor={`${uid}-income`} className={labelClass}>Valor da renda (R$)</label>
              <Controller name="income" control={control} render={({ field }) => <CurrencyInput id={`${uid}-income`} value={field.value} onChangeValue={field.onChange} onBlur={field.onBlur} className={inputClass} showBadge={false} />} />
            </div>}
          </div>
        </section>)}
        <section><h2 className="mb-4 text-sm font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">Dados bancários</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <div><label htmlFor={`${uid}-bank-account`} className={labelClass}>Possui conta corrente?</label>
              <select id={`${uid}-bank-account`} {...register('has_bank_account')} className={inputClass}><option value="">Selecione</option><option value="sim">Sim</option><option value="nao">Não</option></select>
            </div>
            <div><label htmlFor={`${uid}-bank`} className={labelClass}>Banco</label><input id={`${uid}-bank`} {...register('bank_name')} placeholder="Ex.: Caixa, Santander" className={inputClass} /></div>
            <div><label htmlFor={`${uid}-branch`} className={labelClass}>Número da agência</label><input id={`${uid}-branch`} {...register('bank_branch')} className={inputClass} /></div>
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
