import { supabase } from '@/pages/utils/supabaseConfig';
import { normalizeFlorencaCompositionShape } from './florencaCatalog';
import { planSchema, type Plan } from './plan';

const TABLE = 'room_planner_projects';
const PROJECT_SUMMARY_COLUMNS = 'id,name,updated_at,created_at';
const PROJECT_DETAIL_COLUMNS = 'id,name,data,updated_at,created_at';
const REQUEST_TIMEOUT_MS = 12_000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RoomPlannerProjectSummary = {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
};

export type RoomPlannerProjectRecord = RoomPlannerProjectSummary & {
  plan: Plan;
};

export interface RoomPlannerRepository {
  listProjects: () => Promise<RoomPlannerProjectSummary[]>;
  getProject: (id: string) => Promise<RoomPlannerProjectRecord | null>;
  createProject: (plan: Plan) => Promise<RoomPlannerProjectRecord>;
  updateProject: (id: string, plan: Plan) => Promise<RoomPlannerProjectSummary>;
  deleteProject: (id: string) => Promise<void>;
}

type SummaryRow = {
  id: string;
  name: string;
  updated_at: string;
  created_at: string;
};

type DetailRow = SummaryRow & {
  data: unknown;
};

export function isValidProjectId(id?: string): id is string {
  return Boolean(id && UUID_REGEX.test(id));
}

export function normalizePlanData(plan: Plan): Plan {
  let changed = false;
  const shapes = plan.shapes.map(shape => {
    const next = normalizeFlorencaCompositionShape(shape);
    if (next !== shape) changed = true;
    return next;
  });
  return changed ? { ...plan, shapes } : plan;
}

function mapSummary(row: SummaryRow): RoomPlannerProjectSummary {
  return {
    id: row.id,
    name: row.name,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

function mapDetail(row: DetailRow): RoomPlannerProjectRecord {
  const parsed = planSchema.safeParse(row.data);
  const plan: Plan = parsed.success
    ? normalizePlanData({ ...parsed.data, name: row.name || parsed.data.name })
    : { version: 1, name: row.name || 'Projeto', shapes: [] };
  return {
    ...mapSummary(row),
    plan,
  };
}

async function withTimeout<T>(promise: PromiseLike<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Tempo esgotado ao comunicar com o banco de dados.')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const supabaseRoomPlannerRepository: RoomPlannerRepository = {
  async listProjects() {
    const { data, error } = await withTimeout(
      supabase
        .from(TABLE)
        .select(PROJECT_SUMMARY_COLUMNS)
        .order('updated_at', { ascending: false })
        .limit(100),
    );
    if (error) throw new Error(error.message || 'Não foi possível listar os projetos.');
    return ((data as SummaryRow[] | null) ?? []).map(mapSummary);
  },

  async getProject(id: string) {
    if (!isValidProjectId(id)) return null;
    const { data, error } = await withTimeout(
      supabase
        .from(TABLE)
        .select(PROJECT_DETAIL_COLUMNS)
        .eq('id', id)
        .maybeSingle(),
    );
    if (error) throw new Error(error.message || 'Não foi possível carregar o projeto.');
    if (!data) return null;
    return mapDetail(data as DetailRow);
  },

  async createProject(plan: Plan) {
    const parsed = normalizePlanData(planSchema.parse(plan));
    const { data, error } = await withTimeout(
      supabase
        .from(TABLE)
        .insert({ name: parsed.name, data: parsed })
        .select(PROJECT_DETAIL_COLUMNS)
        .single(),
    );
    if (error || !data) throw new Error(error?.message || 'Não foi possível criar o projeto.');
    return mapDetail(data as DetailRow);
  },

  async updateProject(id: string, plan: Plan) {
    const parsed = normalizePlanData(planSchema.parse(plan));
    const { data, error } = await withTimeout(
      supabase
        .from(TABLE)
        .update({ name: parsed.name, data: parsed })
        .eq('id', id)
        .select(PROJECT_SUMMARY_COLUMNS)
        .single(),
    );
    if (error || !data) throw new Error(error?.message || 'Não foi possível salvar o projeto.');
    return mapSummary(data as SummaryRow);
  },

  async deleteProject(id: string) {
    const { error } = await withTimeout(
      supabase
        .from(TABLE)
        .delete()
        .eq('id', id),
    );
    if (error) throw new Error(error.message || 'Não foi possível excluir o projeto.');
  },
};
