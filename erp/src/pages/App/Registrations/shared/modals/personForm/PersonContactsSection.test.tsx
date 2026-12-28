// @vitest-environment happy-dom
import type React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  identifiers: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarn: vi.fn(),
  onDragEnd: null as ((result: any) => void) | null,
}));

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children, onDragEnd }: any) => {
    mocks.onDragEnd = onDragEnd;
    return <div>{children}</div>;
  },
  Droppable: ({ children }: any) => children({ innerRef: () => {}, droppableProps: {}, placeholder: null }),
  Draggable: ({ children }: any) =>
    children({ innerRef: () => {}, draggableProps: {}, dragHandleProps: {} }, { isDragging: false }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAdministrator: false }),
}));

vi.mock('@/pages/utils/personService', () => ({
  savePerson: mocks.save,
  getPersonByIdentifiers: mocks.identifiers,
  isEmployeeEmailTaken: vi.fn().mockResolvedValue(false),
  isSupplierNameTaken: vi.fn().mockResolvedValue(false),
}));

vi.mock('@/pages/utils/auth/employeeProfileService', () => ({
  getUserProfileByEmail: vi.fn().mockResolvedValue(null),
  getUserProfileByIdOrEmail: vi.fn().mockResolvedValue(null),
  saveEmployeeInProfile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: () => ({ requiredFields: { customer: { phone: false } } }),
}));

vi.mock('@/pages/utils/maps', () => ({
  getAddressByCep: vi.fn().mockResolvedValue(null),
  getShippingRouteUrl: () => '',
}));

vi.mock('@/components/shared/AddressAutocompleteInput', () => ({
  AddressAutocompleteInput: () => null,
}));

vi.mock('@/pages/App/SalesOrder/components/maps/AddressVerificationMap', () => ({
  default: () => null,
}));

vi.mock('@/components/inputs/SmartInput', () => ({
  default: ({
    label,
    value,
    onValueChange,
    placeholder,
  }: {
    label?: string;
    value?: string;
    onValueChange?: (val: string) => void;
    placeholder?: string;
  }) => (
    <input
      aria-label={label || placeholder}
      value={value || ''}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onValueChange?.(e.target.value)}
    />
  ),
}));

vi.mock('react-toastify', () => ({
  toast: {
    error: mocks.toastError,
    success: mocks.toastSuccess,
    warn: mocks.toastWarn,
  },
}));

import PersonFormModal from '../PersonFormModal';
import type Person from '@/pages/types/person.type';

const validAddress = {
  cep: '80000000',
  street: 'Rua XV de Novembro',
  number: '100',
  neighborhood: 'Centro',
  city: 'Curitiba',
  state: 'PR',
  complement: '',
  observation: '',
};

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.identifiers.mockResolvedValue(null);
  mocks.save.mockImplementation(async (_collection, data) => ({ ...data, id: 'saved-id' }));
});

describe('Check de conferência do telefone no formulário de cliente', () => {
  it('renderiza o check ao lado direito do campo Telefone e bloqueia Criar Cliente até ser marcado', async () => {
    const onClose = vi.fn();
    render(
      <PersonFormModal
        isOpen
        onClose={onClose}
        collectionName="customers"
        title="Cliente"
      />
    );

    const checkbox = screen.getByRole('checkbox', {
      name: 'Confirmar número para contato',
    }) as HTMLInputElement;
    const phoneInput = screen.getByPlaceholderText('(00) 00000-0000');
    const whatsappButton = screen.getByTitle('Verificar WhatsApp');
    const confirmButton = screen.getByRole('button', { name: 'Criar Cliente' });

    expect(checkbox.disabled).toBe(true);
    expect(checkbox.checked).toBe(false);
    // Ordem visual: campo Telefone -> Check -> Botão WhatsApp
    expect(phoneInput.compareDocumentPosition(checkbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(checkbox.compareDocumentPosition(whatsappButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Não \(Loja Física\)/i }));
    fireEvent.change(screen.getByLabelText('Nome Completo *'), { target: { value: 'João Souza' } });
    fireEvent.change(phoneInput, { target: { value: '41999998888' } });
    fireEvent.click(screen.getByRole('button', { name: 'Não Informar' }));

    expect(checkbox.disabled).toBe(false);
    expect(checkbox.checked).toBe(false);

    await act(async () => {
      fireEvent.click(confirmButton);
    });

    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('check ao lado do telefone');

    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => {
      fireEvent.click(confirmButton);
    });

    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][1]).not.toHaveProperty('phoneConfirmed');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('na edição do cliente exige o check em Salvar Alterações e desmarca se o telefone mudar', async () => {
    const existingCustomer: Person = {
      id: 'cust-1',
      type: 'customers',
      personType: 'PF',
      fullName: 'Ana Paula',
      marketingOrigin: 'organic',
      phone: '(41) 99999-8888',
      active: true,
      fullAddress: validAddress,
    };

    render(
      <PersonFormModal
        isOpen
        onClose={vi.fn()}
        person={existingCustomer}
        collectionName="customers"
        title="Cliente"
      />
    );

    const checkbox = screen.getByRole('checkbox', {
      name: 'Confirmar número para contato',
    }) as HTMLInputElement;
    const phoneInput = screen.getByPlaceholderText('(00) 00000-0000');
    const saveButton = screen.getByRole('button', { name: 'Salvar Alterações' });

    expect(checkbox.checked).toBe(false);
    expect(checkbox.disabled).toBe(false);

    await act(async () => {
      fireEvent.click(saveButton);
    });
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    fireEvent.change(phoneInput, { target: { value: '41988887777' } });
    expect(checkbox.checked).toBe(false);

    await act(async () => {
      fireEvent.click(saveButton);
    });
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(checkbox);
    await act(async () => {
      fireEvent.click(saveButton);
    });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][1]).not.toHaveProperty('phoneConfirmed');
  });

  it('dispensa e desabilita o check quando "Não possui?" está marcado', async () => {
    const onClose = vi.fn();
    render(
      <PersonFormModal
        isOpen
        onClose={onClose}
        collectionName="customers"
        title="Cliente"
      />
    );

    const phoneInput = screen.getByPlaceholderText('(00) 00000-0000');
    const checkbox = screen.getByRole('checkbox', {
      name: 'Confirmar número para contato',
    }) as HTMLInputElement;

    fireEvent.click(screen.getByRole('button', { name: /Não \(Loja Física\)/i }));
    fireEvent.change(screen.getByLabelText('Nome Completo *'), { target: { value: 'Carlos Lima' } });
    fireEvent.change(phoneInput, { target: { value: '41999998888' } });
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Não possui?' }));
    expect(checkbox.checked).toBe(false);
    expect(checkbox.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Não Informar' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Criar Cliente' }));
    });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('não renderiza o check para fornecedores', () => {
    render(
      <PersonFormModal
        isOpen
        onClose={vi.fn()}
        collectionName="suppliers"
        title="Fornecedor"
      />
    );

    expect(screen.queryByRole('checkbox', { name: 'Confirmar número para contato' })).toBeNull();
  });
});

describe('Lista de contatos do cliente', () => {
  it('adiciona e remove linhas, valida os campos visíveis e grava os contatos na ordem da lista', async () => {
    render(<PersonFormModal isOpen onClose={vi.fn()} collectionName="customers" title="Cliente" />);

    const main = within(screen.getByRole('group', { name: 'Contato principal' }));
    const add = screen.getByRole('button', { name: 'Novo' });
    const submit = screen.getByRole('button', { name: 'Criar Cliente' });
    expect((main.getByLabelText('Tipo') as HTMLSelectElement).value).toBe('own');
    expect(main.queryByRole('textbox', { name: 'Nome do contato' })).toBeNull();
    expect(main.queryByRole('button', { name: /Remover/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Não \(Loja Física\)/i }));
    fireEvent.change(screen.getByLabelText('Nome Completo *'), { target: { value: 'Ana Souza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Não Informar' }));

    fireEvent.change(main.getByLabelText('Tipo'), { target: { value: 'third_party' } });
    fireEvent.change(main.getByRole('textbox', { name: 'Nome do contato' }), { target: { value: '  Bruno  ' } });
    fireEvent.click(add);
    fireEvent.click(add);
    const second = within(screen.getByRole('group', { name: 'Contato 2' }));
    const third = within(screen.getByRole('group', { name: 'Contato 3' }));
    expect((second.getByLabelText('Tipo') as HTMLSelectElement).value).toBe('third_party');
    expect(second.getByRole('textbox', { name: 'Nome do contato' })).toBeTruthy();

    fireEvent.change(third.getByRole('textbox', { name: 'Telefone' }), { target: { value: '41988887777' } });
    fireEvent.change(third.getByLabelText('Tipo'), { target: { value: 'own' } });
    expect(third.queryByRole('textbox', { name: 'Nome do contato' })).toBeNull();

    await act(async () => { fireEvent.click(submit); });
    expect(main.getByText('Informe o número do contato.')).toBeTruthy();
    expect(second.getByText('Informe o número do contato.')).toBeTruthy();
    expect(second.getByText('Informe o nome do contato.')).toBeTruthy();
    expect(mocks.identifiers).not.toHaveBeenCalled();

    fireEvent.click(second.getByRole('button', { name: 'Remover contato 2' }));
    const remaining = within(screen.getByRole('group', { name: 'Contato 2' }));
    expect((remaining.getByRole('textbox', { name: 'Telefone' }) as HTMLInputElement).value).toBe('(41) 98888-7777');
    fireEvent.change(main.getByRole('textbox', { name: 'Telefone principal' }), { target: { value: '41999998888' } });
    fireEvent.click(main.getByRole('checkbox'));
    await act(async () => { fireEvent.click(submit); });

    expect(mocks.save).toHaveBeenCalledWith('customers', expect.objectContaining({
      phone: '(41) 99999-8888',
      phoneContactName: 'Bruno',
      additionalContacts: [{ type: 'own', phone: '(41) 98888-7777', name: '' }],
    }));
    expect(mocks.save.mock.calls[0][1]).not.toHaveProperty('contacts');
  });

  it('destaca o contato principal e permite reordenar pelo botão à esquerda promovendo novo principal', async () => {
    render(<PersonFormModal isOpen onClose={vi.fn()} collectionName="customers" title="Cliente" />);

    const mainGroup = screen.getByRole('group', { name: 'Contato principal' });
    const main = within(mainGroup);
    const singleHandle = main.getByRole('button', { name: 'Arrastar contato principal para ordenar' }) as HTMLButtonElement;
    const mainPhone = main.getByRole('textbox', { name: 'Telefone principal' });
    expect(singleHandle.disabled).toBe(true);
    expect(singleHandle.compareDocumentPosition(mainPhone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(mainPhone.className).toContain('font-bold');
    expect(mainPhone.className).toContain('text-base');

    fireEvent.click(screen.getByRole('button', { name: /Não \(Loja Física\)/i }));
    fireEvent.change(screen.getByLabelText('Nome Completo *'), { target: { value: 'Marina Costa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Não Informar' }));
    fireEvent.change(mainPhone, { target: { value: '41911112222' } });
    fireEvent.click(main.getByRole('checkbox'));
    expect((main.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);

    // Ativa "Não possui?" para confirmar que promover outro contato desativa noPhone
    fireEvent.click(screen.getByRole('button', { name: 'Não possui?' }));

    fireEvent.click(screen.getByRole('button', { name: 'Novo' }));
    const second = within(screen.getByRole('group', { name: 'Contato 2' }));
    const secondPhone = second.getByRole('textbox', { name: 'Telefone' });
    const secondHandle = second.getByRole('button', { name: 'Arrastar contato 2 para ordenar' }) as HTMLButtonElement;
    expect(secondHandle.disabled).toBe(false);
    expect(secondHandle.compareDocumentPosition(secondPhone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(secondPhone.className).toContain('text-sm');
    expect(secondPhone.className).not.toContain('font-bold');

    fireEvent.change(secondPhone, { target: { value: '41988887777' } });
    fireEvent.change(second.getByRole('textbox', { name: 'Nome do contato' }), { target: { value: 'Carla' } });

    // Reordena via DragDropContext onDragEnd (arrastar contato 2 para posição 0)
    await act(async () => {
      mocks.onDragEnd?.({
        draggableId: '1',
        source: { droppableId: 'customer-contacts', index: 1 },
        destination: { droppableId: 'customer-contacts', index: 0 },
      });
    });

    const newMain = within(screen.getByRole('group', { name: 'Contato principal' }));
    const newSecond = within(screen.getByRole('group', { name: 'Contato 2' }));
    const newMainPhone = newMain.getByRole('textbox', { name: 'Telefone principal' }) as HTMLInputElement;
    expect(newMainPhone.value).toBe('(41) 98888-7777');
    expect(newMainPhone.disabled).toBe(false);
    expect((newMain.getByRole('textbox', { name: 'Nome do contato' }) as HTMLInputElement).value).toBe('Carla');
    expect((newMain.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);

    // Preenche o contato que foi rebaixado e confirma o novo principal antes de salvar
    fireEvent.change(newSecond.getByRole('textbox', { name: 'Telefone' }), { target: { value: '41933334444' } });
    fireEvent.click(newMain.getByRole('checkbox'));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Criar Cliente' }));
    });

    expect(mocks.save).toHaveBeenCalledWith('customers', expect.objectContaining({
      phone: '(41) 98888-7777',
      phoneContactName: 'Carla',
      noPhone: false,
      additionalContacts: [{ type: 'own', phone: '(41) 93333-4444', name: '' }],
    }));
  });
});
