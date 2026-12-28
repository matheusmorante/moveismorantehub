import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  upsert: vi.fn(),
  alert: vi.fn(),
  canUsePermission: vi.fn(),
}));

vi.mock('react-native', () => ({
  View: ({
    children,
    accessibilityRole,
    accessibilityLabel,
    accessibilityState,
    accessibilityActions,
    onAccessibilityAction,
    onLayout,
  }: any) => {
    const canMoveUp = accessibilityActions?.some((action: any) => action.name === 'moveUp');
    const canMoveDown = accessibilityActions?.some((action: any) => action.name === 'moveDown');
    if (onLayout) onLayout({ nativeEvent: { layout: { height: 120 } } });
    return (
      <div
        role={accessibilityRole}
        aria-label={accessibilityLabel}
        aria-disabled={accessibilityState?.disabled ? 'true' : undefined}
        data-can-move-up={canMoveUp ? 'true' : undefined}
        data-can-move-down={canMoveDown ? 'true' : undefined}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' && canMoveUp) onAccessibilityAction?.({ nativeEvent: { actionName: 'moveUp' } });
          if (e.key === 'ArrowDown' && canMoveDown) onAccessibilityAction?.({ nativeEvent: { actionName: 'moveDown' } });
        }}
      >
        {children}
      </div>
    );
  },
  Animated: {
    View: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
    Value: class {
      setValue() {}
    },
  },
  PanResponder: {
    create: () => ({ panHandlers: {} }),
  },
  Text: ({ children, accessibilityRole }: React.PropsWithChildren<{ accessibilityRole?: string }>) =>
    <span role={accessibilityRole === 'alert' ? 'alert' : undefined}>{children}</span>,
  ScrollView: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  KeyboardAvoidingView: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  ActivityIndicator: () => <span />,
  Modal: ({ children }: React.PropsWithChildren) => <div role="dialog">{children}</div>,
  TouchableOpacity: ({ children, onPress, disabled, accessibilityRole, accessibilityLabel, accessibilityState }: any) => (
    <button onClick={onPress} disabled={disabled} role={accessibilityRole} aria-label={accessibilityLabel} aria-checked={accessibilityState?.checked}>
      {children}
    </button>
  ),
  StyleSheet: { create: (value: unknown) => value, hairlineWidth: 1 },
  Platform: { OS: 'android' },
  Alert: { alert: mocks.alert },
}));

vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));

vi.mock('lucide-react-native', () =>
  Object.fromEntries(['X', 'UserPlus', 'Plus', 'Check', 'Square', 'Trash2', 'GripVertical'].map((icon) => [icon, () => null])),
);

vi.mock('../../../mobile/src/components/shared/FormTextInput', () => ({
  FormTextInput: React.forwardRef<HTMLInputElement, any>(
    ({ accessibilityLabel, value, onChangeText, editable }, ref) =>
      <input ref={ref} aria-label={accessibilityLabel} value={value} disabled={!editable} onChange={(e) => onChangeText(e.target.value)} />,
  ),
}));

vi.mock('../../../mobile/src/contexts/AuthContext', () => ({
  useAuth: () => ({ canUsePermission: mocks.canUsePermission }),
}));

vi.mock('../../../mobile/src/services/supabaseClient', () => ({
  supabase: { from: (table: string) => table === 'settings' ? { select: mocks.select } : { upsert: mocks.upsert } },
}));

import { NewCustomerAction } from '../../../mobile/src/features/orders/customer-registration/NewCustomerAction';

beforeEach(() => {
  mocks.canUsePermission.mockReturnValue(true);
  mocks.select.mockReturnValue({ eq: () => ({ maybeSingle: async () => ({ data: { customer: {} }, error: null }) }) });
  mocks.upsert.mockResolvedValue({ error: null, status: 201 });
});
afterEach(cleanup);

async function openForm() {
  render(<NewCustomerAction dark={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Novo cliente' }));
  await screen.findByLabelText('Nome completo');
}

function fillMainContact() {
  fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Ana Ramos' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Loja física' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Não informar endereço' }));
  fireEvent.change(screen.getByLabelText('Telefone principal'), { target: { value: '41999998888' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Confirmar número para contato' }));
}

describe('Cadastro de cliente em Vendas no app', () => {
  it('protege o botão pela permissão de cadastro', () => {
    mocks.canUsePermission.mockReturnValue(false);
    render(<NewCustomerAction dark={false} />);
    expect(mocks.canUsePermission).toHaveBeenCalledWith('createEditPeople', ['manager']);
    expect(screen.queryByRole('button', { name: 'Novo cliente' })).toBeNull();
    expect(mocks.select).not.toHaveBeenCalled();
  });

  it('bloqueia linhas incompletas e envia apenas os contatos preenchidos sob o contrato do ERP', async () => {
    await openForm();
    expect(screen.getByRole('radio', { name: 'Tipo do contato 1, Próprio' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByLabelText('Nome do contato 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remover contato 1' })).toBeNull();

    fillMainContact();
    fireEvent.click(screen.getByRole('radio', { name: 'Tipo do contato 1, De terceiro' }));
    fireEvent.change(screen.getByLabelText('Nome do contato 1'), { target: { value: '  João  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Novo contato' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar cliente' })); });

    expect(screen.getByRole('radio', { name: 'Tipo do contato 2, De terceiro' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Informe o número do contato.')).toBeTruthy();
    expect(screen.getByText('Informe o nome do contato.')).toBeTruthy();
    expect(mocks.upsert).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remover contato 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Novo contato' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Tipo do contato 2, Próprio' }));
    expect(screen.queryByLabelText('Nome do contato 2')).toBeNull();
    fireEvent.change(screen.getByLabelText('Telefone do contato 2'), { target: { value: '4133334444' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar cliente' })); });

    expect(mocks.upsert).toHaveBeenCalledTimes(1);
    const [customer] = mocks.upsert.mock.calls[0];
    expect(customer).toMatchObject({
      person_type: 'customers',
      phone: '(41) 99999-8888',
      address: {
        phoneContactName: 'João',
        additionalContacts: [{ type: 'own', name: '', phone: '(41) 3333-4444' }],
      },
    });
    expect(customer).not.toHaveProperty('phoneConfirmed');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('permite reordenar contatos pelo botão à esquerda promovendo novo contato principal', async () => {
    await openForm();
    const firstHandle = screen.getByRole('button', { name: 'Arrastar contato principal para ordenar' });
    expect(firstHandle.getAttribute('aria-disabled')).toBe('true');

    fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Lucas Dias' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Loja física' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Não informar endereço' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sem telefone' }));

    fireEvent.click(screen.getByRole('button', { name: 'Novo contato' }));
    const secondHandle = screen.getByRole('button', { name: 'Arrastar contato 2 para ordenar' });
    expect(secondHandle.getAttribute('aria-disabled')).toBeNull();
    expect(secondHandle.compareDocumentPosition(screen.getByLabelText('Telefone do contato 2')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Telefone do contato 2'), { target: { value: '41977776666' } });
    fireEvent.change(screen.getByLabelText('Nome do contato 2'), { target: { value: 'Paula' } });

    fireEvent.keyDown(secondHandle, { key: 'ArrowUp' });

    const newMainPhone = screen.getByLabelText('Telefone principal') as HTMLInputElement;
    expect(newMainPhone.value).toBe('(41) 97777-6666');
    expect(newMainPhone.disabled).toBe(false);
    expect((screen.getByLabelText('Nome do contato 1') as HTMLInputElement).value).toBe('Paula');
    expect(screen.getByRole('checkbox', { name: 'Confirmar número para contato' }).getAttribute('aria-checked')).toBe('false');

    fireEvent.change(screen.getByLabelText('Telefone do contato 2'), { target: { value: '41944445555' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Confirmar número para contato' }));

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar cliente' })); });

    expect(mocks.upsert).toHaveBeenCalledTimes(1);
    const [customer] = mocks.upsert.mock.calls[0];
    expect(customer).toMatchObject({
      phone: '(41) 97777-6666',
      address: {
        noPhone: false,
        phoneContactName: 'Paula',
        additionalContacts: [{ type: 'own', name: '', phone: '(41) 94444-5555' }],
      },
    });
  });

  it('repete a mesma gravação se a resposta inicial for incerta', async () => {
    mocks.upsert.mockRejectedValueOnce(new Error('Conexão interrompida'));
    await openForm();
    fillMainContact();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar cliente' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar gravação' })); });
    expect(mocks.upsert).toHaveBeenCalledTimes(2);
    expect(mocks.upsert.mock.calls[1]).toEqual(mocks.upsert.mock.calls[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
