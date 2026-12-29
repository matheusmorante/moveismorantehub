// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FormFooter from './FormFooter';

const props = {
  currentOrder: { orderType: 'sale' } as any,
  totalOrderValue: 250,
  isSaving: false,
  draftAutoSaveStatus: 'saving' as const,
  showDraftAutoSave: true,
  onCompleteOrder: vi.fn(),
  currentStep: 1,
};

describe('FormFooter', () => {
  afterEach(cleanup);

  it('exibe spinner durante a gravação e confirmação quando a alteração é salva', () => {
    const { container, rerender } = render(<FormFooter {...props} />);

    expect(screen.getByRole('status').textContent).toContain('Salvando alteração...');
    expect(container.querySelector('.bi-arrow-repeat.animate-spin')).not.toBeNull();

    rerender(<FormFooter {...props} draftAutoSaveStatus="saved" />);

    expect(screen.getByRole('status').textContent).toContain('Alteração processada e salva');
    expect(container.querySelector('.bi-check-circle-fill')).not.toBeNull();
  });

  it('oculta o autosave durante a edição de um pedido existente', () => {
    render(<FormFooter {...props} showDraftAutoSave={false} />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('mantém alinhamento horizontal e botões confortáveis para toque no mobile', () => {
    const { rerender } = render(
      <FormFooter {...props} currentStep={2} onPrev={vi.fn()} onNext={vi.fn()} showDraftAutoSave={false} />
    );

    const prevButton = screen.getByRole('button', { name: 'Anterior' });
    const nextButton = screen.getByRole('button', { name: 'Próxima Etapa' });
    expect(prevButton.className).toContain('min-h-11');
    expect(prevButton.className).toContain('shrink-0');
    expect(nextButton.className).toContain('min-h-11');
    expect(nextButton.className).toContain('flex-1');
    expect(nextButton.className).toContain('min-w-0');
    expect(nextButton.className).not.toContain('px-10 py-3');

    const totalLabel = screen.getByText('Total do Pedido');
    expect(totalLabel.closest('.self-end')).toBeNull();

    rerender(
      <FormFooter
        {...props}
        currentStep={5}
        onPrev={vi.fn()}
        buttonLabel="Finalizar Cadastro"
        showDraftAutoSave={false}
      />
    );

    const completeButton = screen.getByRole('button', { name: 'Finalizar Cadastro' });
    expect(completeButton.className).toContain('min-h-11');
    expect(completeButton.className).toContain('flex-1');
    expect(completeButton.className).toContain('min-w-0');
    expect(completeButton.className).not.toContain('px-10 py-3');
  });
});
