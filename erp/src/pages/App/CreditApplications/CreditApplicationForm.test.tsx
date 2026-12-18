// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreditApplicationForm } from './CreditApplicationForm';
import { creditApplicationPayload, creditApplicationSchema, creditApplicationValues, emptyCreditApplication } from './creditApplicationModel';
import { saveCreditApplication } from './creditApplicationService';

vi.mock('./creditApplicationService', () => ({ saveCreditApplication: vi.fn().mockResolvedValue(undefined) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const requiredValues = {
  ...emptyCreditApplication, full_name: 'Pessoa Exemplo', rg: '1234', birth_date: '1990-01-01', birth_uf: 'SC', rg_uf: 'SC',
  mother_name: 'Outra Pessoa', sex: 'Feminino', postcode: '88000-000', street: 'Rua Exemplo', address_number: '1',
  neighborhood: 'Centro', city: 'Cidade Exemplo', address_uf: 'SC', complement: 'Sem complemento', occupation: 'Não se aplica',
};

describe('ficha de crediário', () => {
  it('aceita os campos opcionais vazios e exige os marcados', () => {
    expect(creditApplicationSchema.safeParse(requiredValues).success).toBe(true);
    const incomplete = creditApplicationSchema.safeParse({ ...requiredValues, complement: '', occupation: '', birth_uf: '' });
    expect(incomplete.success).toBe(false);
    if (!incomplete.success) expect(incomplete.error.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(['complement', 'occupation', 'birth_uf']));
    const payload = creditApplicationPayload(requiredValues);
    expect(payload.cpf).toBeNull();
    expect(payload.has_bank_account).toBeNull();
    expect(creditApplicationPayload({ ...requiredValues, has_bank_account: 'nao' }).has_bank_account).toBe(false);
  });

  it('mostra erros antes de enviar uma ficha incompleta', async () => {
    render(<CreditApplicationForm publicForm onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }));
    await waitFor(() => expect(screen.getAllByText('Campo obrigatório').length).toBeGreaterThan(0));
    expect(saveCreditApplication).not.toHaveBeenCalled();
  });

  it('envia os dados obrigatórios preenchidos sem exigir os opcionais', async () => {
    const onSaved = vi.fn();
    render(<CreditApplicationForm publicForm onSaved={onSaved} />);
    const fields: Array<[string, string]> = [
      ['Nome completo', 'Pessoa Exemplo'], ['RG', '1234'], ['Data de nascimento', '1990-01-01'],
      ['UF de nascimento', 'SC'], ['UF de emissão do RG', 'SC'], ['Nome completo da mãe', 'Outra Pessoa'],
      ['Sexo', 'Feminino'], ['CEP', '88000-000'], ['Rua ou avenida', 'Rua Exemplo'], ['Número', '1'],
      ['Bairro', 'Centro'], ['Cidade', 'Cidade Exemplo'], ['UF', 'SC'], ['Complemento', 'Sem complemento'], ['Função', 'Não se aplica'],
    ];
    fields.forEach(([label, value]) => fireEvent.change(screen.getByLabelText((text) => text.replace('*', '').trim() === label), { target: { value } }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(saveCreditApplication).toHaveBeenCalledWith(expect.objectContaining({ full_name: 'Pessoa Exemplo', cpf: '', occupation: 'Não se aplica' }), undefined);
  });

  it('restaura campos opcionais vazios e a resposta sobre conta corrente', () => {
    const record = { ...requiredValues, id: 'example', created_at: '2026-12-10T10:00:00Z', has_bank_account: false, cpf: null };
    const values = creditApplicationValues(record as never);
    expect(values.cpf).toBe('');
    expect(values.has_bank_account).toBe('nao');
  });
});
