// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpeningGallery } from './OpeningGallery';
import Properties from './Properties';
import { createOpening } from './plan';

afterEach(cleanup);

describe('Escolha e edição de aberturas', () => {
  it('mostra os modelos com miniatura, medidas e seleção de porta ou janela', () => {
    const onSwitch = vi.fn();
    const onPick = vi.fn();
    const props = { onSwitch, onPick };
    const view = render(<OpeningGallery kind="window" active="slide2" {...props} />);
    expect(view.container.querySelectorAll('.rp-opening-thumb')).toHaveLength(8);
    expect(screen.getByRole('button', { name: /2 folhas.*1,40 × 1,22/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /4 folhas/ }));
    expect(onPick).toHaveBeenCalledWith('slide4');
    fireEvent.click(screen.getByRole('button', { name: 'Porta' }));
    expect(onSwitch).toHaveBeenCalledWith('door');
    view.rerender(<OpeningGallery kind="door" {...props} />);
    expect(view.container.querySelectorAll('.rp-opening-thumb')).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: /Camarão/ }));
    expect(onPick).toHaveBeenCalledWith('fold');
  });

  it('troca o modelo de janela sem perder medidas e posição', async () => {
    const shape = { ...createOpening('window', 'a', 'slide3'), host: 'sala', side: 2, offset: 3, sill: 0 };
    const apply = vi.fn(() => true);
    render(<Properties shape={shape} apply={apply} remove={vi.fn()} pickSurface={vi.fn()} close={vi.fn()} />);
    expect(screen.queryByRole('option', { name: 'Pivotante' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'fixed' } });
    fireEvent.input(screen.getByLabelText('Altura (m)'), { target: { value: '1,45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(apply).toHaveBeenCalledWith({ ...shape, variant: 'fixed', h: 1.45 }));
  });

  it('valida antes de inverter e aplica a mudança de modelo junto com o sentido', async () => {
    const shape = { ...createOpening('door', 'b'), host: 'sala', offset: 2 };
    const apply = vi.fn(() => true);
    render(<Properties shape={shape} apply={apply} remove={vi.fn()} pickSurface={vi.fn()} close={vi.fn()} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pivot' } });
    fireEvent.input(screen.getByLabelText('Largura (m)'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Inverter abertura' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();
    fireEvent.input(screen.getByLabelText('Largura (m)'), { target: { value: '1,10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Inverter abertura' }));
    await waitFor(() => expect(apply).toHaveBeenCalledWith({ ...shape, variant: 'pivot', w: 1.1, flip: true }));
  });
});
