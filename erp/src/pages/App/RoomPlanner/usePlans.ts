import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { useZodForm } from '../../../hooks/useZodForm';
import { example } from './example';
import { planSchema, resolvePlanSettings, type Plan, type PlanSettings } from './plan';

export type PlanSettingsPatch = Partial<Omit<PlanSettings, 'layers' | 'locks'>> & {
  layers?: Partial<PlanSettings['layers']>;
  locks?: Partial<PlanSettings['locks']>;
};

const projectSchema = z.object({ id: z.string().min(1), plan: planSchema });
type Project = z.infer<typeof projectSchema>;
const initial = { id: 'example', plan: example };

function load(key: string) {
  try {
    const raw = localStorage.getItem(key);
    const projects = raw ? projectSchema.array().nonempty().parse(JSON.parse(raw)) : [initial];
    return { projects, readable: true };
  } catch {
    return { projects: [initial], readable: false };
  }
}

export function usePlans(owner: string, notify: (message: string) => void) {
  const key = 'morantehub:ambientes:v1:' + owner;
  const [source] = useState(() => load(key));
  const [projects, setProjects] = useState<Project[]>(source.projects);
  const [saved, setSaved] = useState(source.readable);
  const [past, setPast] = useState<Plan[]>([]);
  const [future, setFuture] = useState<Plan[]>([]);
  const current = projects[0];
  const { plan } = current;
  const { validateValues } = useZodForm(planSchema, plan);
  const lastWrite = useRef(source.projects);

  useEffect(() => {
    if (lastWrite.current === projects || !source.readable) return;
    lastWrite.current = projects;
    void validateValues(plan).then(parsed => {
      if (!parsed || lastWrite.current !== projects) return;
      try {
        localStorage.setItem(key, JSON.stringify([{ ...current, plan: parsed }, ...projects.slice(1)]));
        setSaved(true);
      } catch {
        setSaved(false);
      }
    });
  }, [projects, current, key, plan, source.readable, validateValues]);

  function activate(project: Project) {
    setProjects([project, ...projects.filter(p => p.id !== project.id)]);
    setPast([]);
    setFuture([]);
  }
  function update(next: Plan) {
    setProjects([{ ...current, plan: next }, ...projects.slice(1)]);
  }
  function updateSettings(patch: PlanSettingsPatch) {
    const currentSettings = resolvePlanSettings(plan.settings);
    update({
      ...plan,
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
      notify(issue.code === 'custom' ? issue.message : 'Confira as medidas e os limites da planta.');
      return false;
    }
    setPast([...past.slice(-49), plan]);
    setFuture([]);
    update(result.data);
    return true;
  }
  function step(redo: boolean) {
    const list = redo ? future : past;
    if (!list.length) return;
    const target = list[list.length - 1];
    update(plan.settings ? { ...target, settings: plan.settings } : { ...target, settings: undefined });
    setPast(redo ? [...past, plan] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, plan]);
  }
  const download = useCallback(async () => {
    const data = await validateValues(plan);
    if (!data) return notify('Verifique as medidas antes de salvar a planta.');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = data.name.replace(/[^a-z0-9á-ú _-]/gi, '_') + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Download iniciado. Use “Abrir arquivo” para editar a planta novamente.');
  }, [plan, notify, validateValues]);

  async function readFile(file: File) {
    try {
      if (file.size > 1_000_000) throw new Error();
      const data = await validateValues(JSON.parse(await file.text()));
      if (!data) throw new Error();
      return data;
    } catch {
      notify('Arquivo inválido. Abra uma planta JSON de até 1 MB salva neste editor.');
    }
  }
  return {
    plan, projects, saved, activate, commit, updateSettings, step, download, readFile,
    canUndo: !!past.length, canRedo: !!future.length,
  };
}
