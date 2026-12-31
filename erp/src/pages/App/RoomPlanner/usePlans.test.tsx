// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: {} }));

import { example } from './example';
import { resolvePlanSettings, type Plan } from './plan';
import type {
  RoomPlannerProjectRecord,
  RoomPlannerProjectSummary,
  RoomPlannerRepository,
} from './roomPlannerService';
import { usePlans } from './usePlans';

function createMemoryRepository(initial: RoomPlannerProjectRecord[] = []) {
  const store = new Map<string, RoomPlannerProjectRecord>();
  for (const item of initial) {
    store.set(item.id, structuredClone(item));
  }
  let seq = 1;
  let tick = 100;
  const nextUuid = () => `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;
  const nextIso = () => new Date(Date.UTC(2026, 11, 30, 12, 0, tick++)).toISOString();

  const repository: RoomPlannerRepository = {
    async listProjects(): Promise<RoomPlannerProjectSummary[]> {
      return [...store.values()]
        .map(({ id, name, updatedAt, createdAt }) => ({ id, name, updatedAt, createdAt }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getProject(id: string): Promise<RoomPlannerProjectRecord | null> {
      const found = store.get(id);
      return found ? structuredClone(found) : null;
    },
    async createProject(plan: Plan): Promise<RoomPlannerProjectRecord> {
      const now = nextIso();
      const record: RoomPlannerProjectRecord = {
        id: nextUuid(),
        name: plan.name,
        plan: structuredClone(plan),
        createdAt: now,
        updatedAt: now,
      };
      store.set(record.id, structuredClone(record));
      return structuredClone(record);
    },
    async updateProject(id: string, plan: Plan): Promise<RoomPlannerProjectSummary> {
      const existing = store.get(id);
      if (!existing) throw new Error('Projeto não encontrado.');
      const now = nextIso();
      const updated: RoomPlannerProjectRecord = {
        ...existing,
        name: plan.name,
        plan: structuredClone(plan),
        updatedAt: now,
      };
      store.set(id, structuredClone(updated));
      return { id: updated.id, name: updated.name, updatedAt: updated.updatedAt, createdAt: updated.createdAt };
    },
    async deleteProject(id: string): Promise<void> {
      store.delete(id);
    },
  };

  return { repository, store };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Persistência colaborativa de projetos no banco e rotas por URL', () => {
  it('compartilha projetos salvos no banco entre diferentes usuários e sincroniza a rota URL', async () => {
    const { repository } = createMemoryRepository();
    const notifyA = vi.fn();
    const onNavigateA = vi.fn();

    const userA = renderHook(() => usePlans('operador-a', notifyA, {
      onNavigateProject: onNavigateA,
      repository,
    }));
    await waitFor(() => expect(userA.result.current.loading).toBe(false));
    const initialId = userA.result.current.activeId!;
    expect(onNavigateA).toHaveBeenCalledWith(initialId, { replace: true });

    let createdId = '';
    await act(async () => {
      const created = await userA.result.current.createProject({ version: 1, name: 'Cozinha Cliente João', shapes: [] });
      createdId = created!.id;
    });
    expect(onNavigateA).toHaveBeenCalledWith(createdId);
    expect(userA.result.current.projects).toHaveLength(2);
    userA.unmount();

    // Outro usuário acessando /ambientes abre diretamente o projeto mais recente e pode editá-lo.
    const notifyB = vi.fn();
    const onNavigateB = vi.fn();
    const userB = renderHook(() => usePlans('operador-b', notifyB, {
      onNavigateProject: onNavigateB,
      repository,
    }));
    await waitFor(() => expect(userB.result.current.loading).toBe(false));
    expect(userB.result.current.activeId).toBe(createdId);
    expect(userB.result.current.plan.name).toBe('Cozinha Cliente João');
    expect(onNavigateB).toHaveBeenCalledWith(createdId, { replace: true });

    act(() => {
      userB.result.current.commit({ ...userB.result.current.plan, name: 'Cozinha João (Editado por B)' });
    });
    await act(async () => {
      expect(await userB.result.current.saveNow()).toBe(true);
    });
    userB.unmount();

    // Operador A abre pela URL do projeto específico e vê a edição feita pelo Operador B.
    const reopenedA = renderHook(() => usePlans('operador-a', notifyA, {
      projectId: createdId,
      repository,
    }));
    await waitFor(() => expect(reopenedA.result.current.loading).toBe(false));
    expect(reopenedA.result.current.activeId).toBe(createdId);
    expect(reopenedA.result.current.plan.name).toBe('Cozinha João (Editado por B)');
  });

  it('abre projeto específico pela URL e cai para o mais recente quando o ID da URL não existe', async () => {
    const idOld = '11111111-1111-4111-8111-111111111111';
    const idNew = '22222222-2222-4222-8222-222222222222';
    const { repository } = createMemoryRepository([
      {
        id: idOld,
        name: 'Projeto Antigo',
        plan: { ...example, name: 'Projeto Antigo' },
        createdAt: '2026-12-30T10:00:00.000Z',
        updatedAt: '2026-12-30T10:00:00.000Z',
      },
      {
        id: idNew,
        name: 'Projeto Recente',
        plan: { ...example, name: 'Projeto Recente' },
        createdAt: '2026-12-30T11:00:00.000Z',
        updatedAt: '2026-12-30T11:00:00.000Z',
      },
    ]);

    const notify = vi.fn();
    const onNavigate = vi.fn();
    const byUrl = renderHook(() => usePlans('operador', notify, {
      projectId: idOld,
      onNavigateProject: onNavigate,
      repository,
    }));
    await waitFor(() => expect(byUrl.result.current.loading).toBe(false));
    expect(byUrl.result.current.activeId).toBe(idOld);
    expect(byUrl.result.current.plan.name).toBe('Projeto Antigo');
    expect(notify).not.toHaveBeenCalled();
    byUrl.unmount();

    const missing = renderHook(() => usePlans('operador', notify, {
      projectId: '99999999-9999-4999-8999-999999999999',
      onNavigateProject: onNavigate,
      repository,
    }));
    await waitFor(() => expect(missing.result.current.loading).toBe(false));
    expect(missing.result.current.activeId).toBe(idNew);
    expect(missing.result.current.plan.name).toBe('Projeto Recente');
    expect(onNavigate).toHaveBeenCalledWith(idNew, { replace: true });
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('não encontrado'));
  });

  it('mantém histórico de desfazer/refazer, recusa geometria inválida e persiste no banco com autosave', async () => {
    const { repository, store } = createMemoryRepository();
    const notify = vi.fn();
    const { result } = renderHook(() => usePlans('teste', notify, { repository }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const next = { ...example, name: 'Primeira alteração' };
    act(() => { result.current.commit(next); });
    act(() => { result.current.commit({ ...example, shapes: [example.shapes[0], example.shapes[0]] }); });
    expect(result.current.plan.name).toBe(next.name);
    expect(notify).toHaveBeenCalledWith('Há itens repetidos no projeto.');

    act(() => result.current.step(false));
    expect(result.current.plan.name).toBe(example.name);
    expect(result.current.canRedo).toBe(true);

    act(() => result.current.step(true));
    expect(result.current.plan.name).toBe(next.name);

    act(() => result.current.step(false));
    act(() => { result.current.commit({ ...example, name: 'Segunda alteração' }); });
    expect(result.current.canRedo).toBe(false);

    await waitFor(
      () => expect(store.get(result.current.activeId!)?.name).toBe('Segunda alteração'),
      { timeout: 2500 },
    );
    expect(result.current.saveStatus).toBe('saved');
  });

  it('persiste configurações de parede, portas abertas e materiais isoladamente por projeto sem desfazer no Ctrl+Z', async () => {
    const { repository, store } = createMemoryRepository();
    const notify = vi.fn();
    const editor = renderHook(() => usePlans('operador-cfg', notify, { repository }));
    await waitFor(() => expect(editor.result.current.loading).toBe(false));
    const projectAId = editor.result.current.activeId!;

    const room0 = editor.result.current.plan.shapes[0];
    if (room0.type !== 'room') throw new Error('Esperava ambiente');

    act(() => editor.result.current.updateSettings({
      wallView: 'facing',
      fullHeight: false,
      shadows: true,
      eyeHeight: 1.78,
      openDoors: { 'porta-a': true },
      layers: { grid: false, dimensions: false },
    }));
    act(() => editor.result.current.commit({
      ...editor.result.current.plan,
      name: 'Projeto A',
      shapes: [
        { ...room0, floorMaterial: 'piso-marmore-calacatta', wallMaterials: { '0': 'parede-ripado-freijo' } },
        ...editor.result.current.plan.shapes.slice(1),
      ],
    }));

    // Desfazer reverte nome/shapes mas preserva configurações do painel.
    act(() => editor.result.current.step(false));
    expect(editor.result.current.plan.name).toBe(example.name);
    expect(resolvePlanSettings(editor.result.current.plan.settings)).toEqual({
      wallView: 'facing',
      fullHeight: false,
      shadows: true,
      eyeHeight: 1.78,
      openDoors: { 'porta-a': true },
      layers: { items: true, labels: true, dimensions: false, grid: false, annotations: true },
      locks: { structure: false, items: false, annotations: false },
    });

    // Refaz para salvar materiais do Projeto A no banco.
    act(() => editor.result.current.step(true));
    await act(async () => {
      await editor.result.current.saveNow();
    });

    // Cria Projeto B com configurações próprias.
    let projectBId = '';
    await act(async () => {
      const created = await editor.result.current.createProject({ ...example, name: 'Projeto B', shapes: [] });
      projectBId = created!.id;
    });
    expect(resolvePlanSettings(editor.result.current.plan.settings)).toEqual({
      wallView: 'none',
      fullHeight: true,
      shadows: false,
      eyeHeight: 1.65,
      openDoors: {},
      layers: { items: true, labels: true, dimensions: true, grid: true, annotations: true },
      locks: { structure: false, items: false, annotations: false },
    });
    act(() => editor.result.current.updateSettings({
      wallView: 'all',
      eyeHeight: 1.52,
      layers: { labels: false },
      locks: { structure: true },
    }));
    await act(async () => {
      await editor.result.current.saveNow();
    });

    const savedA = store.get(projectAId)!;
    const savedB = store.get(projectBId)!;
    expect(resolvePlanSettings(savedA.plan.settings).wallView).toBe('facing');
    expect(resolvePlanSettings(savedA.plan.settings).shadows).toBe(true);
    expect(resolvePlanSettings(savedA.plan.settings).openDoors).toEqual({ 'porta-a': true });
    expect(savedA.plan.shapes[0].type === 'room' && savedA.plan.shapes[0].floorMaterial).toBe('piso-marmore-calacatta');
    expect(savedA.plan.shapes[0].type === 'room' && savedA.plan.shapes[0].wallMaterials?.['0']).toBe('parede-ripado-freijo');
    expect(resolvePlanSettings(savedB.plan.settings).wallView).toBe('all');
    expect(resolvePlanSettings(savedB.plan.settings).shadows).toBe(false);
    expect(resolvePlanSettings(savedB.plan.settings).openDoors).toEqual({});
    expect(resolvePlanSettings(savedB.plan.settings).locks.structure).toBe(true);

    // Leitura de arquivo JSON (legado e atual) e rejeição de inválido.
    await act(async () => {
      const legacy = new File([JSON.stringify(example)], 'legado.json', { type: 'application/json' });
      const parsedLegacy = await editor.result.current.readFile(legacy);
      expect(parsedLegacy?.settings).toBeUndefined();
      const savedFile = new File([JSON.stringify(savedA.plan)], 'salvo.json', { type: 'application/json' });
      const parsedSaved = await editor.result.current.readFile(savedFile);
      expect(parsedSaved?.settings).toEqual(savedA.plan.settings);
      const bad = new File(['{"version":1}'], 'erro.json', { type: 'application/json' });
      expect(await editor.result.current.readFile(bad)).toBeUndefined();
    });
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Arquivo inválido'));
  });

  it('migra rascunhos antigos do localStorage uma única vez quando o banco está vazio e permite excluir projetos', async () => {
    const legacyKey = 'morantehub:ambientes:v1:operador-legado';
    localStorage.setItem(legacyKey, JSON.stringify([
      { id: 'old-1', plan: { version: 1, name: 'Projeto Migrado', shapes: [] } },
    ]));

    const { repository, store } = createMemoryRepository();
    const notify = vi.fn();
    const onNavigate = vi.fn();
    const { result } = renderHook(() => usePlans('operador-legado', notify, {
      onNavigateProject: onNavigate,
      repository,
    }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.plan.name).toBe('Projeto Migrado');
    expect(localStorage.getItem(legacyKey)).toBeNull();
    const migratedId = result.current.activeId!;
    expect(store.size).toBe(1);

    // Excluir o único projeto cria automaticamente um novo projeto vazio e atualiza a URL.
    await act(async () => {
      expect(await result.current.deleteProject(migratedId)).toBe(true);
    });
    expect(store.has(migratedId)).toBe(false);
    expect(result.current.activeId).not.toBe(migratedId);
    expect(result.current.plan.name).toBe('Novo projeto');
    expect(onNavigate).toHaveBeenLastCalledWith(result.current.activeId, { replace: true });
  });
});
