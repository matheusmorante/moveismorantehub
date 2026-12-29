// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePlans } from './usePlans';
import { example } from './example';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Rascunhos locais de ambientes', () => {
  it('recupera a planta mais recente do operador e mantém os demais projetos', async () => {
    const notify = vi.fn();
    const editor = renderHook(() => usePlans('operador-a', notify));
    act(() => editor.result.current.activate({ id: 'nova', plan: { ...example, name: 'Minha casa', shapes: [] } }));
    await waitFor(() => expect(localStorage.length).toBe(1));
    editor.unmount();
    const other = renderHook(() => usePlans('operador-b', notify));
    expect(other.result.current.plan.name).toBe(example.name);
    const reopened = renderHook(() => usePlans('operador-a', notify));
    expect(reopened.result.current.plan.name).toBe('Minha casa');
    expect(reopened.result.current.projects).toHaveLength(2);
    expect(notify).not.toHaveBeenCalled();
  });

  it('mantém o histórico após recusar geometria inválida e limpa refazer após outra edição', async () => {
    const notify = vi.fn();
    const { result } = renderHook(() => usePlans('teste', notify));
    const next = { ...example, name: 'Primeira alteração' };
    act(() => { result.current.commit(next); });
    act(() => { result.current.commit({ ...example, shapes: [example.shapes[0], example.shapes[0]] }); });
    expect(result.current.plan.name).toBe(next.name);
    expect(notify).toHaveBeenCalledOnce();
    act(() => result.current.step(false));
    expect(result.current.plan.name).toBe(example.name);
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.step(true));
    expect(result.current.plan.name).toBe(next.name);
    act(() => result.current.step(false));
    act(() => { result.current.commit({ ...example, name: 'Segunda alteração' }); });
    expect(result.current.canRedo).toBe(false);
    await waitFor(() => expect(localStorage.getItem(localStorage.key(0)!)).toContain('Segunda alteração'));
  });

  it('preserva os dados locais ilegíveis e alerta que é preciso baixar o arquivo', async () => {
    const notify = vi.fn();
    const key = 'morantehub:ambientes:v1:teste';
    localStorage.setItem(key, 'ilegível');
    const { result } = renderHook(() => usePlans('teste', notify));
    expect(result.current.saved).toBe(false);
    act(() => { result.current.commit({ ...example, name: 'Outro exemplo' }); });
    expect(localStorage.getItem(key)).toBe('ilegível');
    await act(async () => {
      const bad = new File(['{"version":1}'], 'erro.json', { type: 'application/json' });
      expect(await result.current.readFile(bad)).toBeUndefined();
    });
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Arquivo inválido'));
  });
});
