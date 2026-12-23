import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const openURL = vi.hoisted(() => vi.fn());

vi.mock('react-native', () => ({
  Linking: { openURL },
  StyleSheet: { create: (styles: object) => styles },
  View: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Text: ({ children, onPress, accessibilityRole, accessibilityLabel }: any) =>
    <span role={accessibilityRole} aria-label={accessibilityLabel} onClick={onPress}>{children}</span>,
  TouchableOpacity: ({ children, onPress, accessibilityLabel }: any) =>
    <button aria-label={accessibilityLabel} onClick={onPress}>{children}</button>,
}));

vi.mock('lucide-react-native', () =>
  Object.fromEntries(['Mail', 'MessageCircle', 'Phone', 'User', 'FileText', 'UserCheck'].map((icon) => [icon, () => null])),
);

import { CustomerSection } from '../../../mobile/src/components/order-details/sections/CustomerSection';

afterEach(cleanup);

describe('Contatos no detalhe nativo da venda', () => {
  it('agrupa os números do cliente e abre o WhatsApp do número acionado', () => {
    openURL.mockResolvedValue(undefined);
    render(<CustomerSection customer={{
      fullName: 'Carlos Alberto',
      phone: '(41) 90000-0001',
      phoneContactName: 'Ana de Exemplo',
      additionalContacts: [
        { type: 'own', name: '', phone: '(41) 90000-0002' },
        { type: 'own', name: '', phone: '(41) 90000-0003' },
        { type: 'third_party', name: 'Bruno de Exemplo', phone: '(41) 90000-0004' },
      ],
    }} />);

    const own = screen.getByText('Cliente').parentElement?.parentElement;
    expect(own?.textContent).toContain('(41) 90000-0002, (41) 90000-0003');
    expect(own?.textContent).not.toContain('(41) 90000-0001');
    expect(screen.getByText('Ana de Exemplo').parentElement?.textContent).toContain('(41) 90000-0001');
    expect(screen.getByText('Bruno de Exemplo').parentElement?.textContent).toContain('(41) 90000-0004');

    fireEvent.click(screen.getByRole('link', { name: 'Conversar no WhatsApp pelo número (41) 90000-0003' }));
    fireEvent.click(screen.getByRole('button', { name: 'Conversar no WhatsApp com Ana de Exemplo' }));
    expect(openURL).toHaveBeenNthCalledWith(1, 'https://wa.me/5541900000003');
    expect(openURL).toHaveBeenNthCalledWith(2, 'https://wa.me/5541900000001');
  });
});
