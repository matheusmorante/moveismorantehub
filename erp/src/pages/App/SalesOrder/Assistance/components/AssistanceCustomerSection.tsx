import React, { useEffect, useRef, useState } from 'react';
import { changeAddressField } from '@/../../shared-utils/addressSelection';
import { cepLookupFormSchema } from '@/../../shared-utils/lookupFormSchemas';
import { PatternFormat as PatternFormatBase } from 'react-number-format';
import { toast } from 'react-toastify';
const PatternFormat = PatternFormatBase as any;

import CustomerData from '@/pages/types/customerData.type';
import SmartInput from '@/components/inputs/SmartInput';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { getAddressByCep } from '@/pages/utils/maps';

interface AssistanceCustomerSectionProps {
  customerData: CustomerData;
  setCustomerData: React.Dispatch<React.SetStateAction<CustomerData>>;
  onOpenSearch?: () => void;
  errors: Record<string, string>;
  isLinked?: boolean;
}

const AssistanceCustomerSection: React.FC<AssistanceCustomerSectionProps> = ({
  customerData,
  setCustomerData,
  errors,
  isLinked,
}) => {
  const cepLookupForm = useZodForm(cepLookupFormSchema, { cep: '' });
  const cepLookupRevision = useRef(0);
  const inFlightCepRef = useRef('');
  const lastResolvedCepRef = useRef('');
  const activeRef = useRef(true);
  const [cepLoading, setCepLoading] = useState(false);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      cepLookupRevision.current += 1;
    };
  }, []);

  const updateCustomer = (field: string, value: any) => {
    setCustomerData((current) => ({ ...current, [field]: value }));
  };

  const updateAddress = (field: string, value: any) => {
    setCustomerData((current) => ({
      ...current,
      fullAddress: changeAddressField(current.fullAddress, field, value),
    }));
  };

  const lookupCep = async (rawCep: string, { showInvalidError }: { showInvalidError: boolean }) => {
    const cleanCep = rawCep.replace(/\D/g, '');
    if (cleanCep.length === 8 && (cleanCep === lastResolvedCepRef.current || cleanCep === inFlightCepRef.current)) {
      return;
    }

    const revision = ++cepLookupRevision.current;
    const values = await cepLookupForm.validateValues({ cep: rawCep }, (formErrors) => {
      if (showInvalidError && activeRef.current) {
        toast.error(Object.values(flattenFormErrors(formErrors))[0] || 'Informe um CEP com 8 dígitos.');
      }
    });

    if (!values || revision !== cepLookupRevision.current || !activeRef.current) return;

    inFlightCepRef.current = values.cep;
    setCepLoading(true);
    try {
      const data = await getAddressByCep(values.cep);
      if (revision !== cepLookupRevision.current || !activeRef.current) return;

      const hasLookupError =
        !data ||
        Boolean((data as { error?: unknown; errors?: unknown }).error) ||
        Boolean((data as { error?: unknown; errors?: unknown }).errors);

      if (hasLookupError) {
        toast.warning('CEP não encontrado.');
        return;
      }

      lastResolvedCepRef.current = values.cep;
      setCustomerData((prev) => {
        if (prev.fullAddress?.cep?.replace(/\D/g, '') !== values.cep) return prev;
        let nextAddress = prev.fullAddress;
        if (data.street) nextAddress = changeAddressField(nextAddress, 'street', data.street);
        if (data.neighborhood) nextAddress = changeAddressField(nextAddress, 'neighborhood', data.neighborhood);
        if (data.city) nextAddress = changeAddressField(nextAddress, 'city', data.city);
        if (data.state) nextAddress = changeAddressField(nextAddress, 'state', data.state.toUpperCase());
        return nextAddress === prev.fullAddress ? prev : { ...prev, fullAddress: nextAddress };
      });
    } catch {
      if (revision === cepLookupRevision.current && activeRef.current) {
        toast.error('Não foi possível consultar o CEP. Tente novamente.');
      }
    } finally {
      if (inFlightCepRef.current === values.cep) inFlightCepRef.current = '';
      if (revision === cepLookupRevision.current && activeRef.current) setCepLoading(false);
    }
  };

  const handleCepChange = (
    values: { formattedValue?: string; value: string },
    sourceInfo?: { source?: string },
  ) => {
    if (sourceInfo?.source && sourceInfo.source !== 'event') return;
    const nextCep = values.formattedValue ?? values.value;
    const cleanCep = nextCep.replace(/\D/g, '');
    if (cleanCep !== lastResolvedCepRef.current) {
      lastResolvedCepRef.current = '';
    }
    if (cleanCep !== inFlightCepRef.current) {
      cepLookupRevision.current += 1;
      inFlightCepRef.current = '';
      setCepLoading(false);
    }
    updateAddress('cep', nextCep);
    if (cleanCep.length === 8) {
      void lookupCep(nextCep, { showInvalidError: false });
    }
  };

  const handleCepBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (!e.target.value.trim()) return;
    void lookupCep(e.target.value, { showInvalidError: true });
  };

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 flex items-center gap-2">
        <i className="bi bi-person-fill text-amber-500" />
        Dados do Cliente
      </h3>

      <div className="flex flex-col gap-2 relative group/field">
        <SmartInput
          label="Nome Completo *"
          required
          value={customerData.fullName}
          onValueChange={(val: string) => updateCustomer('fullName', val)}
          tableName="customers"
          columnName="name"
          placeholder="Nome do cliente solicitante..."
          icon="bi-person"
          error={!!errors.customer_fullName}
        />
        {errors.customer_fullName && (
          <div className="absolute left-0 -top-7 hidden group-hover/field:flex items-center px-2 py-1 bg-red-500 text-white text-[9px] font-black uppercase rounded shadow-lg z-50 whitespace-nowrap animate-fade-in">
            {errors.customer_fullName}
            <div className="absolute -bottom-1 left-4 w-2 h-2 bg-red-500 rotate-45" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 relative group/field">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Telefone / WhatsApp {!customerData.noPhone && <span className="text-red-500">*</span>}
          </label>
          <button
            type="button"
            onClick={() => {
              const newVal = !customerData.noPhone;
              setCustomerData({
                ...customerData,
                noPhone: newVal,
                phone: newVal ? '' : customerData.phone,
              });
            }}
            className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg transition-all ${
              customerData.noPhone
                ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            {customerData.noPhone ? (
              <>
                <i className="bi bi-phone-mute mr-1" /> S/ Telefone
              </>
            ) : (
              'Não possui?'
            )}
          </button>
        </div>
        <div className="flex gap-2">
          <PatternFormat
            format="(##) #####-####"
            type="tel"
            value={customerData.phone}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              updateCustomer('phone', e.target.value)
            }
            placeholder={customerData.noPhone ? 'NÃO POSSUI TELEFONE' : '(00) 00000-0000'}
            disabled={customerData.noPhone}
            className={`w-full border-b-2 bg-transparent py-2 px-1 text-sm font-bold text-slate-700 dark:text-slate-300 focus:outline-none transition-all ${
              errors.customer_phone && !customerData.noPhone
                ? 'border-red-500'
                : 'border-slate-200 dark:border-slate-800 focus:border-amber-400'
            } ${customerData.noPhone ? 'opacity-50 grayscale' : ''}`}
          />
          <button
            type="button"
            onClick={() => {
              if (!customerData.phone || customerData.noPhone) return;
              const cleanPhone = customerData.phone.replace(/\D/g, '');
              const finalPhone =
                cleanPhone.length >= 10 && cleanPhone.length <= 11 ? `55${cleanPhone}` : cleanPhone;
              window.open(`https://wa.me/${finalPhone}`, '_blank');
            }}
            disabled={customerData.noPhone}
            title="Verificar WhatsApp"
            className={`shrink-0 w-12 flex items-center justify-center bg-[#25D366] hover:bg-[#128C7E] text-white rounded-2xl transition-all shadow-sm shadow-[#25D366]/30 active:scale-95 ${
              customerData.noPhone ? 'opacity-50 grayscale pointer-events-none' : ''
            }`}
          >
            <i className="bi bi-whatsapp text-lg" />
          </button>
        </div>
      </div>

      <div className="p-5 bg-slate-50 dark:bg-slate-950 rounded-3xl border border-slate-100 dark:border-slate-800 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Endereço da Assistência
          </span>
          <span className="text-[9px] font-bold text-slate-400">
            Local onde será realizado o serviço
          </span>
        </div>

        <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="assistance-customer-cep"
              className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
            >
              CEP (opcional)
            </label>
            {cepLoading && (
              <span
                role="status"
                className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-600 dark:text-amber-400"
              >
                <i className="bi bi-arrow-repeat animate-spin" />
                Buscando...
              </span>
            )}
          </div>
          <PatternFormat
            id="assistance-customer-cep"
            format="#####-###"
            inputMode="numeric"
            value={customerData.fullAddress?.cep || ''}
            onValueChange={handleCepChange}
            onBlur={handleCepBlur}
            placeholder="00000-000"
            className="w-full border-b-2 border-slate-200 dark:border-slate-800 bg-transparent py-2 px-1 text-sm font-bold text-slate-700 dark:text-slate-300 focus:border-amber-400 focus:outline-none transition-all"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <SmartInput
              label="Logradouro"
              value={customerData.fullAddress?.street || ''}
              onValueChange={(val: string) => updateAddress('street', val)}
              tableName="customers"
              columnName="street"
              placeholder="Rua / Avenida..."
            />
          </div>
          <div>
            <SmartInput
              label="Número"
              value={customerData.fullAddress?.number || ''}
              onValueChange={(val: string) => updateAddress('number', val)}
              tableName="customers"
              columnName="number"
              placeholder="Nº..."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <SmartInput
              label="Bairro"
              value={customerData.fullAddress?.neighborhood || ''}
              onValueChange={(val: string) => updateAddress('neighborhood', val)}
              tableName="customers"
              columnName="neighborhood"
              placeholder="Bairro..."
            />
          </div>
          <div>
            <SmartInput
              label="Cidade"
              value={customerData.fullAddress?.city || ''}
              onValueChange={(val: string) => updateAddress('city', val)}
              tableName="customers"
              columnName="city"
              placeholder="Cidade..."
            />
          </div>
          <div>
            <SmartInput
              label="Complemento"
              value={customerData.fullAddress?.complement || ''}
              onValueChange={(val: string) => updateAddress('complement', val)}
              tableName="customers"
              columnName="complement"
              placeholder="Apto / Bloco..."
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssistanceCustomerSection;
