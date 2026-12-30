import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { useZodForm } from '../../../hooks/useZodForm';
import { example } from './example';
import { planSchema, resolvePlanSettings, type Plan, type PlanSettings } from './plan';
import {
  isValidProjectId,
  normalizePlanData,
  supabaseRoomPlannerRepository,
  type RoomPlannerProjectRecord,
  type RoomPlannerProjectSummary,
  type RoomPlannerRepository,
} from './roomPlannerService';

export type PlanSettingsPatch = Partial<Omit<PlanSettings, 'layers' | 'locks'>> & {
  layers?: Partial<PlanSettings['layers']>;
  locks?: Partial<PlanSettings['locks']>;
};

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'dirty' | 'error';

const legacyProjectSchema = z.object({ id: z.string().min(1), plan: planSchema });
const AUTOSAVE_DEBOUNCE_MS = 800;

function readLegacyLocalProjects(owner: string): Plan[] {
  try {
    const raw = localStorage.getItem('morantehub:ambientes:v1:' + owner);
    if (!raw) return [];
    const parsed = legacyProjectSchema.array().nonempty().safeParse(JSON.parse(raw));
    if (!parsed.success) return [];
    return parsed.data.map(entry => normalizePlanData(entry.plan));
  } catch {
    return [];
  }
}

function clearLegacyLocalProjects(owner: string) {
  try {
    localStorage.removeItem('morantehub:ambientes:v1:' + owner);
  } catch {
    // ignora storage indisponível
  }
}

function sortByRecent(list: RoomPlannerProjectSummary[]) {
  return [...list].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function usePlans(
  owner: string,
  notify: (message: string) => void,
  options?: {
    projectId?: string;
    onNavigateProject?: (id: string, opts?: { replace?: boolean }) => void;
    repository?: RoomPlannerRepository;
  },
) {
  const repo = options?.repository ?? supabaseRoomPlannerRepository;
  const routeProjectId = options?.projectId;
  const onNavigateRef = useRef(options?.onNavigateProject);
  onNavigateRef.current = options?.onNavigateProject;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const [projects, setProjects] = useState<RoomPlannerProjectSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan>(example);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('loading');
  const [past, setPast] = useState<Plan[]>([]);
  const [future, setFuture] = useState<Plan[]>([]);

  const { validateValues } = useZodForm(planSchema, plan);

  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const planRef = useRef<Plan>(plan);
  planRef.current = plan;
  const projectsRef = useRef<RoomPlannerProjectSummary[]>(projects);
  projectsRef.current = projects;
  const loadingRef = useRef<boolean>(loading);
  loadingRef.current = loading;
  const lastSavedJsonRef = useRef<string>('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savingRef = useRef<Promise<boolean> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const applyLoadedRecord = useCallback((record: RoomPlannerProjectRecord, list?: RoomPlannerProjectSummary[]) => {
    const normalized = normalizePlanData(record.plan);
    lastSavedJsonRef.current = JSON.stringify(normalized);
    activeIdRef.current = record.id;
    planRef.current = normalized;
    loadingRef.current = false;
    setActiveId(record.id);
    setPlan(normalized);
    setPast([]);
    setFuture([]);
    setSaveStatus('saved');
    setLoading(false);
    if (list) {
      const merged = list.some(item => item.id === record.id)
        ? list.map(item => (item.id === record.id ? { id: record.id, name: record.name, updatedAt: record.updatedAt, createdAt: record.createdAt } : item))
        : [{ id: record.id, name: record.name, updatedAt: record.updatedAt, createdAt: record.createdAt }, ...list];
      const sorted = sortByRecent(merged);
      projectsRef.current = sorted;
      setProjects(sorted);
    }
  }, []);

  const persistCurrent = useCallback(async (showFeedback = false): Promise<boolean> => {
    const targetId = activeIdRef.current;
    if (!targetId) return false;
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = undefined;
    }

    const currentPlan = planRef.current;
    const parsed = await validateValues(currentPlan);
    if (!parsed) {
      if (showFeedback) notifyRef.current('Confira as medidas e os dados antes de salvar o projeto.');
      return false;
    }

    const serialized = JSON.stringify(parsed);
    if (serialized === lastSavedJsonRef.current) {
      setSaveStatus('saved');
      if (showFeedback) notifyRef.current('Projeto já está salvo no banco de dados.');
      return true;
    }

    setSaveStatus('saving');
    const task = (async () => {
      try {
        const updated = await repo.updateProject(targetId, parsed);
        if (!mountedRef.current) return true;
        if (activeIdRef.current === targetId) {
          lastSavedJsonRef.current = serialized;
          setSaveStatus(JSON.stringify(planRef.current) === serialized ? 'saved' : 'dirty');
        }
        setProjects(prev => sortByRecent(
          prev.some(item => item.id === updated.id)
            ? prev.map(item => (item.id === updated.id ? updated : item))
            : [updated, ...prev],
        ));
        if (showFeedback) notifyRef.current('Projeto salvo no banco de dados.');
        return true;
      } catch (err) {
        if (!mountedRef.current) return false;
        setSaveStatus('error');
        notifyRef.current(
          err instanceof Error ? `Erro ao salvar projeto: ${err.message}` : 'Não foi possível salvar o projeto no banco.',
        );
        return false;
      } finally {
        savingRef.current = null;
      }
    })();

    savingRef.current = task;
    return task;
  }, [repo, validateValues]);

  // Carregamento inicial e troca de projeto pela rota /ambientes/:projectId.
  useEffect(() => {
    let cancelled = false;
    // Se a URL já corresponde ao projeto ativo em memória, não refaz fetch.
    if (routeProjectId && activeIdRef.current === routeProjectId && !loadingRef.current) {
      return;
    }

    const failsafe = setTimeout(() => {
      if (!cancelled) {
        loadingRef.current = false;
        setLoading(false);
      }
    }, 15_000);

    async function loadFromRoute() {
      if (activeIdRef.current && activeIdRef.current !== routeProjectId && JSON.stringify(planRef.current) !== lastSavedJsonRef.current) {
        await persistCurrent(false);
      } else if (savingRef.current) {
        await savingRef.current;
      }
      if (cancelled) return;
      loadingRef.current = true;
      setLoading(true);
      setSaveStatus('loading');
      try {
        const list = await repo.listProjects();
        if (cancelled) return;

        // 1) Se há projectId na URL, tenta carregar esse projeto diretamente do banco.
        if (routeProjectId) {
          if (isValidProjectId(routeProjectId)) {
            const found = await repo.getProject(routeProjectId);
            if (cancelled) return;
            if (found) {
              applyLoadedRecord(found, list);
              return;
            }
          }
          notifyRef.current('Projeto não encontrado. Abrindo o projeto mais recente.');
        }

        // 2) Se existem projetos salvos no banco, abre o mais recente e sincroniza a URL.
        if (list.length > 0) {
          const latest = await repo.getProject(list[0].id);
          if (cancelled) return;
          if (latest) {
            applyLoadedRecord(latest, list);
            onNavigateRef.current?.(latest.id, { replace: true });
            return;
          }
        }

        // 3) Banco ainda vazio: migra eventuais rascunhos locais antigos uma única vez ou cria o projeto inicial.
        const legacyPlans = readLegacyLocalProjects(owner);
        const plansToSeed = legacyPlans.length ? legacyPlans : [example];
        const createdRecords: RoomPlannerProjectRecord[] = [];
        for (const seedPlan of plansToSeed.slice().reverse()) {
          const created = await repo.createProject(seedPlan);
          createdRecords.push(created);
        }
        if (cancelled) return;
        if (legacyPlans.length) clearLegacyLocalProjects(owner);
        const activeRecord = createdRecords[createdRecords.length - 1];
        const summaries = createdRecords.map(r => ({
          id: r.id, name: r.name, updatedAt: r.updatedAt, createdAt: r.createdAt,
        }));
        applyLoadedRecord(activeRecord, summaries);
        onNavigateRef.current?.(activeRecord.id, { replace: true });
      } catch (err) {
        if (cancelled) return;
        setLoading(false);
        setSaveStatus('error');
        notifyRef.current(
          err instanceof Error ? err.message : 'Não foi possível carregar os projetos do banco de dados.',
        );
      } finally {
        clearTimeout(failsafe);
      }
    }

    void loadFromRoute();
    return () => {
      cancelled = true;
      clearTimeout(failsafe);
    };
  }, [owner, repo, routeProjectId, applyLoadedRecord, persistCurrent]);

  // Autosave com debounce sempre que o projeto ativo sofre alteração.
  useEffect(() => {
    if (loading || !activeId) return;
    const serialized = JSON.stringify(plan);
    if (serialized === lastSavedJsonRef.current) return;

    setSaveStatus('dirty');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void persistCurrent(false);
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [plan, activeId, loading, persistCurrent]);

  function update(next: Plan) {
    planRef.current = next;
    setPlan(next);
    if (activeIdRef.current) {
      const id = activeIdRef.current;
      setProjects(prev => {
        const updated = prev.map(item => (item.id === id ? { ...item, name: next.name } : item));
        projectsRef.current = updated;
        return updated;
      });
    }
  }

  function updateSettings(patch: PlanSettingsPatch) {
    const currentSettings = resolvePlanSettings(planRef.current.settings);
    update({
      ...planRef.current,
      settings: {
        ...currentSettings,
        ...patch,
        layers: patch.layers ? { ...currentSettings.layers, ...patch.layers } : currentSettings.layers,
        locks: patch.locks ? { ...currentSettings.locks, ...patch.locks } : currentSettings.locks,
      },
    });
  }

  function commit(next: Plan) {
    const result = planSchema.safeParse(next);
    if (!result.success) {
      const issue = result.error.issues[0];
      notifyRef.current(issue.code === 'custom' ? issue.message : 'Confira as medidas e os limites do projeto.');
      return false;
    }
    const previous = planRef.current;
    setPast(prev => [...prev.slice(-49), previous]);
    setFuture([]);
    update(result.data);
    return true;
  }

  function step(redo: boolean) {
    const list = redo ? future : past;
    if (!list.length) return;
    const target = list[list.length - 1];
    const current = planRef.current;
    update(current.settings ? { ...target, settings: current.settings } : { ...target, settings: undefined });
    setPast(prev => (redo ? [...prev, current] : prev.slice(0, -1)));
    setFuture(prev => (redo ? prev.slice(0, -1) : [...prev, current]));
  }

  const selectProject = useCallback(async (targetId: string) => {
    if (!targetId || targetId === activeIdRef.current) return;
    if (activeIdRef.current && JSON.stringify(planRef.current) !== lastSavedJsonRef.current) {
      await persistCurrent(false);
    }
    setLoading(true);
    setSaveStatus('loading');
    try {
      const record = await repo.getProject(targetId);
      if (!mountedRef.current) return;
      if (!record) {
        setLoading(false);
        notifyRef.current('Este projeto não existe mais no banco de dados.');
        setProjects(prev => prev.filter(item => item.id !== targetId));
        return;
      }
      applyLoadedRecord(record);
      onNavigateRef.current?.(record.id);
    } catch (err) {
      if (!mountedRef.current) return;
      setLoading(false);
      setSaveStatus('error');
      notifyRef.current(err instanceof Error ? err.message : 'Não foi possível abrir o projeto.');
    }
  }, [repo, persistCurrent, applyLoadedRecord]);

  const createProject = useCallback(async (nextPlan: Plan): Promise<RoomPlannerProjectRecord | null> => {
    const parsed = planSchema.safeParse(nextPlan);
    if (!parsed.success) {
      notifyRef.current('Confira os dados do novo projeto.');
      return null;
    }
    if (activeIdRef.current && JSON.stringify(planRef.current) !== lastSavedJsonRef.current) {
      await persistCurrent(false);
    }
    setSaveStatus('saving');
    try {
      const created = await repo.createProject(parsed.data);
      if (!mountedRef.current) return created;
      applyLoadedRecord(created, [
        { id: created.id, name: created.name, updatedAt: created.updatedAt, createdAt: created.createdAt },
        ...projectsRef.current,
      ]);
      onNavigateRef.current?.(created.id);
      notifyRef.current(`Projeto “${created.name}” criado e salvo no banco.`);
      return created;
    } catch (err) {
      if (!mountedRef.current) return null;
      setSaveStatus('error');
      notifyRef.current(err instanceof Error ? err.message : 'Não foi possível criar o projeto.');
      return null;
    }
  }, [repo, persistCurrent, applyLoadedRecord]);

  const deleteProject = useCallback(async (targetId: string): Promise<boolean> => {
    try {
      await repo.deleteProject(targetId);
      if (!mountedRef.current) return true;
      const remaining = projectsRef.current.filter(item => item.id !== targetId);
      projectsRef.current = remaining;
      setProjects(remaining);
      notifyRef.current('Projeto excluído.');

      if (activeIdRef.current === targetId) {
        if (remaining.length > 0) {
          const nextRecord = await repo.getProject(remaining[0].id);
          if (mountedRef.current && nextRecord) {
            applyLoadedRecord(nextRecord, remaining);
            onNavigateRef.current?.(nextRecord.id, { replace: true });
            return true;
          }
        }
        const fresh = await repo.createProject({ version: 1, name: 'Novo projeto', shapes: [] });
        if (mountedRef.current) {
          applyLoadedRecord(fresh, [{
            id: fresh.id, name: fresh.name, updatedAt: fresh.updatedAt, createdAt: fresh.createdAt,
          }]);
          onNavigateRef.current?.(fresh.id, { replace: true });
        }
      }
      return true;
    } catch (err) {
      if (!mountedRef.current) return false;
      notifyRef.current(err instanceof Error ? err.message : 'Não foi possível excluir o projeto.');
      return false;
    }
  }, [repo, applyLoadedRecord]);

  const saveNow = useCallback(() => persistCurrent(true), [persistCurrent]);

  const download = useCallback(async () => {
    const data = await validateValues(planRef.current);
    if (!data) return notifyRef.current('Verifique as medidas antes de exportar o projeto.');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = data.name.replace(/[^a-z0-9á-ú _-]/gi, '_') + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notifyRef.current('Backup JSON exportado. Use “Importar JSON” para criar um projeto a partir do arquivo.');
  }, [validateValues]);

  async function readFile(file: File) {
    try {
      if (file.size > 1_000_000) throw new Error();
      const data = await validateValues(JSON.parse(await file.text()));
      if (!data) throw new Error();
      return normalizePlanData(data);
    } catch {
      notifyRef.current('Arquivo inválido. Selecione um projeto JSON de até 1 MB salvo neste editor.');
    }
  }

  return {
    activeId,
    plan,
    projects,
    loading,
    saveStatus,
    saved: saveStatus !== 'error',
    selectProject,
    createProject,
    deleteProject,
    saveNow,
    commit,
    updateSettings,
    step,
    download,
    readFile,
    canUndo: !!past.length,
    canRedo: !!future.length,
  };
}
