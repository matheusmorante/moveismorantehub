// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LabelQueueCard } from './LabelQueueCard';

vi.mock('@/components/selectors/ProductAutocomplete', () => ({ default: () => <div /> }));
vi.mock('../ProductSearchInput', () => ({ default: () => <div /> }));
vi.mock('../LabelMobileProductPicker', () => ({ LabelMobileProductPicker: () => <div /> }));

afterEach(cleanup);

function renderCard(category: 'logos' | 'precos' | 'identificacao', item: Record<string, unknown>) {
  const updateItem = vi.fn();
  render(
    <LabelQueueCard
      item={{ quantity: 1, name: 'Item teste', ...item }}
      idx={0}
      isPriceQueue={category === 'precos'}
      shouldShowThumbnail={category !== 'identificacao' && item.printingMode !== 'advanced'}
      labelPhysicalSize={{ widthMm: 42, heightMm: 42 }}
      selectedCategory={category}
      imageBusy={false}
      dragOverIdx={null}
      updateItem={updateItem}
      removeItem={vi.fn()}
      handleImageChange={vi.fn()}
      handleDragStart={vi.fn()}
      handleDragOver={vi.fn()}
      handleDragLeave={vi.fn()}
      handleDrop={vi.fn()}
    />
  );
  return { updateItem };
}

describe('LabelQueueCard - controle de escala em preços e logotipos', () => {
  it.each([
    ['logos sem printingMode', 'logos', { image: 'https://example.com/logo.png', isBlank: false }],
    ['logos em branco', 'logos', { isBlank: true }],
    ['precos modo imagem', 'precos', { printingMode: 'simple', image: 'https://example.com/p.png', isBlank: false }],
    ['precos modo produto', 'precos', { printingMode: 'advanced', productId: 'p1', isBlank: false }],
    ['precos em branco', 'precos', { printingMode: 'advanced', isBlank: true }],
  ] as const)('exibe e ajusta escala para %s', (_label, category, item) => {
    const { updateItem } = renderCard(category, item);

    const input = screen.getByLabelText('Escala da etiqueta (%)') as HTMLInputElement;
    expect(input.value).toBe('100');

    fireEvent.click(screen.getByLabelText('Aumentar escala'));
    expect(updateItem).toHaveBeenCalledWith(0, { scale: 1.05 });

    fireEvent.click(screen.getByLabelText('Diminuir escala'));
    expect(updateItem).toHaveBeenCalledWith(0, { scale: 0.95 });

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value: '85' } });
    expect(updateItem).toHaveBeenCalledWith(0, { scale: 0.85 });
    fireEvent.blur(input);
    expect(updateItem).toHaveBeenCalledWith(0, { scale: 0.85 });
  });

  it('não exibe escala na categoria de identificação', () => {
    renderCard('identificacao', { productId: 'p1', isBlank: false });
    expect(screen.queryByLabelText('Escala da etiqueta (%)')).toBeNull();
  });
});
