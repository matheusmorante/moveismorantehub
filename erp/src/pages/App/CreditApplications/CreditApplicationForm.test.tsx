// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreditApplicationForm } from './CreditApplicationForm';
import { BANK_OPTIONS, creditApplicationPayload, creditApplicationSchema, creditApplicationValues, DOCUMENT_TYPE_OPTIONS, emptyCreditApplication, OCCUPATION_OPTIONS } from './creditApplicationModel';
import { saveCreditApplication } from './creditApplicationService';

vi.mock('./creditApplicationService', () => ({ saveCreditApplication: vi.fn().mockResolvedValue(undefined) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const requiredValues = {
  ...emptyCreditApplication,
  full_name: 'Pessoa Exemplo',
  document_type: 'Identidade',
  rg: '1234',
  birth_date: '1990-01-01',
  birth_uf: 'SC',
  rg_uf: 'SC',
  mother_name: 'Outra Pessoa',
  sex: 'Feminino',
  marital_status: 'Solteiro',
  education_level: 'Médio completo',
  postcode: '88000-000',
  street: 'Rua Exemplo',
  address_number: '1',
  neighborhood: 'Centro',
  city: 'Cidade Exemplo',
  address_uf: 'SC',
  complement: 'Sem complemento',
  residence_status: 'Própria quitada',
  employment_status: 'Autônomo(a)',
  income: 2500,
  has_bank_account: 'nao' as const,
};

describe('ficha de crediário', () => {
  it('aceita os campos condicionais vazios quando inativos e exige os obrigatórios e dependentes ativos', () => {
    expect(creditApplicationSchema.safeParse(requiredValues).success).toBe(true);

    const incomplete = creditApplicationSchema.safeParse({
      ...requiredValues,
      document_type: '',
      marital_status: '',
      education_level: '',
      residence_status: '',
      complement: '',
      birth_uf: '',
      employment_status: '',
      income: null,
      has_bank_account: '',
    });
    expect(incomplete.success).toBe(false);
    if (!incomplete.success) {
      expect(incomplete.error.issues.map((issue) => issue.path[0])).toEqual(
        expect.arrayContaining([
          'document_type', 'marital_status', 'education_level', 'residence_status',
          'complement', 'birth_uf', 'employment_status', 'income', 'has_bank_account',
        ])
      );
    }

    const zeroIncome = creditApplicationSchema.safeParse({ ...requiredValues, income: 0 });
    expect(zeroIncome.success).toBe(false);

    const salariedMissing = creditApplicationSchema.safeParse({
      ...requiredValues,
      employment_status: 'Assalariado(a)',
      occupation: '',
      company_name: '',
      service_time: '',
      commercial_phone: '',
    });
    expect(salariedMissing.success).toBe(false);
    if (!salariedMissing.success) {
      expect(salariedMissing.error.issues.map((issue) => issue.path[0])).toEqual(
        expect.arrayContaining(['occupation', 'company_name', 'service_time', 'commercial_phone'])
      );
    }

    const salariedComplete = creditApplicationSchema.safeParse({
      ...requiredValues,
      employment_status: 'Assalariado(a)',
      occupation: 'Analista',
      company_name: 'Empresa Exemplo',
      service_time: '2 anos',
      commercial_phone: '4133334444',
    });
    expect(salariedComplete.success).toBe(true);

    const bankMissing = creditApplicationSchema.safeParse({
      ...requiredValues,
      has_bank_account: 'sim',
      bank_name: '',
      bank_branch: '',
    });
    expect(bankMissing.success).toBe(false);
    if (!bankMissing.success) {
      expect(bankMissing.error.issues.map((issue) => issue.path[0])).toEqual(
        expect.arrayContaining(['bank_name', 'bank_branch'])
      );
    }

    const bankComplete = creditApplicationSchema.safeParse({
      ...requiredValues,
      has_bank_account: 'sim',
      bank_name: 'Caixa Econômica Federal',
      bank_branch: '1234',
    });
    expect(bankComplete.success).toBe(true);

    const payload = creditApplicationPayload({ ...requiredValues, has_bank_account: 'nao' });
    expect(payload.cpf).toBeNull();
    expect(payload.has_bank_account).toBe(false);
    expect(payload.occupation).toBeNull();
    expect(payload.service_time).toBeNull();
    expect(payload.commercial_phone).toBeNull();
  });

  it('renderiza selects e radios esperados, omite opcionais e só exibe dependentes na condição certa', async () => {
    render(<CreditApplicationForm publicForm onSaved={vi.fn()} />);

    // Campos totalmente opcionais e exclusivos do Multicrediário não aparecem
    for (const removed of [
      /CPF/i,
      /Telefone 1/i, /Responsável pela linha 1/i, /Telefone 2/i, /Responsável pela linha 2/i,
      /Nome referência/i, /Telefone referência/i, /Telefone celular/i,
    ]) {
      expect(screen.queryByLabelText(removed)).toBeNull();
    }

    // Selects obrigatórios presentes
    for (const selectLabel of [
      'Tipo de documento', 'UF de nascimento', 'UF do documento', 'Sexo',
      'Estado civil', 'Escolaridade', 'UF', 'Situação residencial', 'Natureza da ocupação',
    ]) {
      const el = screen.getByLabelText((text) => text.replace('*', '').trim() === selectLabel);
      expect(el.tagName).toBe('SELECT');
    }

    // Campos dependentes ficam ocultos enquanto a condição não estiver selecionada
    expect(screen.queryByLabelText(/Cargo/i)).toBeNull();
    expect(screen.queryByLabelText(/Nome da empresa/i)).toBeNull();
    expect(screen.queryByLabelText(/Tempo de serviço/i)).toBeNull();
    expect(screen.queryByLabelText(/Telefone comercial/i)).toBeNull();
    expect(screen.queryByLabelText(/Banco/i)).toBeNull();
    expect(screen.queryByLabelText(/Agência/i)).toBeNull();

    // Ao selecionar Assalariado(a), Cargo (select) + empresa + tempo + telefone comercial aparecem
    fireEvent.change(screen.getByLabelText((text) => text.replace('*', '').trim() === 'Natureza da ocupação'), {
      target: { value: 'Assalariado(a)' },
    });
    expect(screen.getByLabelText(/Cargo/i).tagName).toBe('SELECT');
    expect(screen.getByLabelText(/Nome da empresa/i)).toBeTruthy();
    expect(screen.getByLabelText(/Tempo de serviço/i)).toBeTruthy();
    expect(screen.getByLabelText(/Telefone comercial/i)).toBeTruthy();

    // Ao trocar para Autônomo(a), voltam a ficar ocultos
    fireEvent.change(screen.getByLabelText((text) => text.replace('*', '').trim() === 'Natureza da ocupação'), {
      target: { value: 'Autônomo(a)' },
    });
    expect(screen.queryByLabelText(/Cargo/i)).toBeNull();
    expect(screen.queryByLabelText(/Nome da empresa/i)).toBeNull();
    expect(screen.queryByLabelText(/Tempo de serviço/i)).toBeNull();
    expect(screen.queryByLabelText(/Telefone comercial/i)).toBeNull();

    // Possui conta corrente? é grupo de radios Sim / Não
    const simRadio = screen.getByRole('radio', { name: 'Sim' });
    const naoRadio = screen.getByRole('radio', { name: 'Não' });
    fireEvent.click(simRadio);
    expect(screen.getByLabelText(/Banco/i).tagName).toBe('SELECT');
    expect(screen.getByLabelText(/Agência/i)).toBeTruthy();

    fireEvent.click(naoRadio);
    expect(screen.queryByLabelText(/Banco/i)).toBeNull();
    expect(screen.queryByLabelText(/Agência/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }));
    await waitFor(() => expect(screen.getAllByText('Campo obrigatório').length).toBeGreaterThan(0));
    expect(saveCreditApplication).not.toHaveBeenCalled();
  });

  it('limpa no payload os campos dependentes quando a condição não está ativa', () => {
    const payload = creditApplicationPayload({
      ...requiredValues,
      employment_status: 'Autônomo(a)',
      occupation: 'Analista',
      company_name: 'Empresa Oculta',
      service_time: '5 anos',
      commercial_phone: '4133330000',
      has_bank_account: 'nao',
      bank_name: 'Itaú',
      bank_branch: '9999',
    });
    expect(payload.occupation).toBeNull();
    expect(payload.company_name).toBeNull();
    expect(payload.service_time).toBeNull();
    expect(payload.commercial_phone).toBeNull();
    expect(payload.bank_name).toBeNull();
    expect(payload.bank_branch).toBeNull();
  });

  it('envia os dados obrigatórios preenchidos sem exigir os dependentes inativos', async () => {
    const onSaved = vi.fn();
    render(<CreditApplicationForm publicForm onSaved={onSaved} />);
    const fields: Array<[string, string]> = [
      ['Nome completo', 'Pessoa Exemplo'], ['Tipo de documento', 'Identidade'], ['Número do documento', '1234'],
      ['Data de nascimento', '1990-01-01'], ['UF de nascimento', 'SC'], ['UF do documento', 'SC'],
      ['Nome completo da mãe', 'Outra Pessoa'], ['Sexo', 'Feminino'], ['Estado civil', 'Solteiro'],
      ['Escolaridade', 'Médio completo'], ['CEP', '88000-000'], ['Rua ou avenida', 'Rua Exemplo'],
      ['Número', '1'], ['Bairro', 'Centro'], ['Cidade', 'Cidade Exemplo'], ['UF', 'SC'],
      ['Complemento', 'Sem complemento'], ['Situação residencial', 'Própria quitada'],
      ['Natureza da ocupação', 'Empresário(a)'], ['Valor da renda (R$)', '350000'],
    ];
    fields.forEach(([label, value]) => fireEvent.change(screen.getByLabelText((text) => text.replace('*', '').trim() === label), { target: { value } }));
    fireEvent.click(screen.getByRole('radio', { name: 'Não' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(saveCreditApplication).toHaveBeenCalledWith(expect.objectContaining({
      full_name: 'Pessoa Exemplo',
      document_type: 'Identidade',
      marital_status: 'Solteiro',
      education_level: 'Médio completo',
      residence_status: 'Própria quitada',
      employment_status: 'Empresário(a)',
      occupation: '',
      income: 3500,
      has_bank_account: 'nao',
    }), undefined);
  });

  it('mantém as listas de tipos de documento, cargos e bancos sem duplicatas e dentro do limite das colunas no banco', () => {
    expect(DOCUMENT_TYPE_OPTIONS).toEqual(['Identidade', 'Habilitação', 'Carteira classe', 'RNE']);
    expect(OCCUPATION_OPTIONS.length).toBeGreaterThanOrEqual(113);
    expect(new Set(OCCUPATION_OPTIONS).size).toBe(OCCUPATION_OPTIONS.length);
    for (const option of OCCUPATION_OPTIONS) {
      expect(option.trim().length).toBeGreaterThan(0);
      expect(option.length).toBeLessThanOrEqual(120);
    }
    expect(BANK_OPTIONS.length).toBe(74);
    expect(new Set(BANK_OPTIONS).size).toBe(BANK_OPTIONS.length);
    for (const option of BANK_OPTIONS) {
      expect(option.trim().length).toBeGreaterThan(0);
      expect(option.length).toBeLessThanOrEqual(100);
    }
  });

  it('restaura campos opcionais vazios e a resposta sobre conta corrente', () => {
    const record = { ...requiredValues, id: 'example', created_at: '2026-12-10T10:00:00Z', has_bank_account: false, cpf: null };
    const values = creditApplicationValues(record as never);
    expect(values.cpf).toBe('');
    expect(values.has_bank_account).toBe('nao');
  });
});
