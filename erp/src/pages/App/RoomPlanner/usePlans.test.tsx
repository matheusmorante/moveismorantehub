// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePlans } from './usePlans';
import { example } from './example';
import { resolvePlanSettings } from './plan';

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

  it('persiste configurações de parede e camadas isoladamente por projeto sem desfazer no Ctrl+Z', async () => {
    const notify = vi.fn();
    const editor = renderHook(() => usePlans('operador-cfg', notify));
    act(() => editor.result.current.updateSettings({
      wallView: 'facing',
      fullHeight: false,
      eyeHeight: 1.78,
      layers: { grid: false, dimensions: false },
    }));
    act(() => editor.result.current.commit({ ...editor.result.current.plan, name: 'Projeto A' }));
    act(() => editor.result.current.step(false));
    expect(editor.result.current.plan.name).toBe(example.name);
    expect(resolvePlanSettings(editor.result.current.plan.settings)).toEqual({
      wallView: 'facing',
      fullHeight: false,
      eyeHeight: 1.78,
      layers: { items: true, labels: true, dimensions: false, grid: false, annotations: true },
      locks: { structure: false, items: false, annotations: false },
    });

    await waitFor(() => expect(localStorage.getItem('morantehub:ambientes:v1:operador-cfg')).toContain('"wallView":"facing"'));

    act(() => editor.result.current.activate({ id: 'projeto-b', plan: { ...example, name: 'Projeto B', shapes: [] } }));
    expect(resolvePlanSettings(editor.result.current.plan.settings)).toEqual({
      wallView: 'none',
      fullHeight: true,
      eyeHeight: 1.65,
      layers: { items: true, labels: true, dimensions: true, grid: true, annotations: true },
      locks: { structure: false, items: false, annotations: false },
    });
    act(() => editor.result.current.updateSettings({ wallView: 'all', eyeHeight: 1.52, layers: { labels: false }, locks: { structure: true } }));
    await waitFor(() => expect(localStorage.getItem('morantehub:ambientes:v1:operador-cfg')).toContain('"wallView":"all"'));
    editor.unmount();

    const reopened = renderHook(() => usePlans('operador-cfg', notify));
    expect(reopened.result.current.plan.name).toBe('Projeto B');
    expect(resolvePlanSettings(reopened.result.current.plan.settings)).toEqual({
      wallView: 'all',
      fullHeight: true,
      eyeHeight: 1.52,
      layers: { items: true, labels: false, dimensions: true, grid: true, annotations: true },
      locks: { structure: true, items: false, annotations: false },
    });
    const projectA = reopened.result.current.projects.find(p => p.id === 'example')!;
    expect(resolvePlanSettings(projectA.plan.settings)).toEqual({
      wallView: 'facing',
      fullHeight: false,
      eyeHeight: 1.78,
      layers: { items: true, labels: true, dimensions: false, grid: false, annotations: true },
      locks: { structure: false, items: false, annotations: false },
    });

    await act(async () => {
      const legacy = new File([JSON.stringify(example)], 'legado.json', { type: 'application/json' });
      const parsedLegacy = await reopened.result.current.readFile(legacy);
      expect(parsedLegacy?.settings).toBeUndefined();
      const saved = new File([JSON.stringify(projectA.plan)], 'salvo.json', { type: 'application/json' });
      const parsedSaved = await reopened.result.current.readFile(saved);
      expect(parsedSaved?.settings).toEqual(projectA.plan.settings);
    });
  });

  it('persiste materiais escolhidos de piso e parede apenas para o projeto correspondente', async () => {
    const notify = vi.fn();
    const editor = renderHook(() => usePlans('operador-mat', notify));
    const room0 = editor.result.current.plan.shapes[0];
    if (room0.type !== 'room') throw new Error('Esperava ambiente');
    act(() => editor.result.current.commit({
      ...editor.result.current.plan,
      shapes: [
        { ...room0, floorMaterial: 'piso-marmore-calacatta', wallMaterials: { '0': 'parede-ripado-freijo' } },
        ...editor.result.current.plan.shapes.slice(1),
      ],
    }));
    await waitFor(() => expect(localStorage.getItem('morantehub:ambientes:v1:operador-mat')).toContain('parede-ripado-freijo'));
    editor.unmount();

    const reopened = renderHook(() => usePlans('operador-mat', notify));
    const savedRoom = reopened.result.current.plan.shapes[0];
    expect(savedRoom.type === 'room' && savedRoom.floorMaterial).toBe('piso-marmore-calacatta');
    expect(savedRoom.type === 'room' && savedRoom.wallMaterials?.['0']).toBe('parede-ripado-freijo');
  });
});
