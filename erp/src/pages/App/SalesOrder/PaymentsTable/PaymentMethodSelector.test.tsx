// @vitest-environment happy-dom
import React, { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PaymentMethodSelector from './PaymentMethodSelector';

afterEach(cleanup);

describe('PaymentMethodSelector', () => {
  it('permite escolher Pix no menu e envia a opção selecionada', async () => {
    const onSelect = vi.fn();
    const SelectorHarness = () => {
      const [isOpen, setIsOpen] = useState(false);
      const dropdownRef = useRef<HTMLDivElement>(null);
      return (
        <PaymentMethodSelector
          method=""
          amount={100}
          isPromissoryPayment={false}
          isOpen={isOpen}
          dropdownRef={dropdownRef}
          onToggle={() => setIsOpen(true)}
          onSelect={onSelect}
        />
      );
    };

    render(<SelectorHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Selecione' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Pix' }));

    expect(onSelect).toHaveBeenCalledWith('Pix');
  });
});
