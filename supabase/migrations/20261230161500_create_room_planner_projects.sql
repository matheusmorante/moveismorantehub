-- Persistência compartilhada dos projetos do editor de Ambientes 2D/3D (RoomPlanner).
-- Qualquer usuário autenticado e aprovado no ERP com acesso ao módulo pode visualizar, criar, editar e excluir projetos.

CREATE TABLE IF NOT EXISTS public.room_planner_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  data jsonb NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_room_planner_projects_updated_at
  ON public.room_planner_projects (updated_at DESC);

CREATE OR REPLACE FUNCTION public.has_room_planner_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = (SELECT auth.uid())
      AND (
        cardinality(array_remove(COALESCE(profile.roles, ARRAY[]::text[]), 'pending')) > 0
        OR (profile.role IS NOT NULL AND profile.role <> 'pending')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.set_room_planner_projects_audit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(NEW.created_by, auth.uid());
    NEW.created_at := COALESCE(NEW.created_at, now());
  END IF;
  NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_room_planner_projects_audit ON public.room_planner_projects;
CREATE TRIGGER trg_room_planner_projects_audit
  BEFORE INSERT OR UPDATE ON public.room_planner_projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_room_planner_projects_audit();

ALTER TABLE public.room_planner_projects ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.room_planner_projects FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.room_planner_projects TO authenticated;

DROP POLICY IF EXISTS "room_planner_projects_select" ON public.room_planner_projects;
CREATE POLICY "room_planner_projects_select"
  ON public.room_planner_projects
  FOR SELECT
  TO authenticated
  USING (public.has_room_planner_access());

DROP POLICY IF EXISTS "room_planner_projects_insert" ON public.room_planner_projects;
CREATE POLICY "room_planner_projects_insert"
  ON public.room_planner_projects
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_room_planner_access());

DROP POLICY IF EXISTS "room_planner_projects_update" ON public.room_planner_projects;
CREATE POLICY "room_planner_projects_update"
  ON public.room_planner_projects
  FOR UPDATE
  TO authenticated
  USING (public.has_room_planner_access())
  WITH CHECK (public.has_room_planner_access());

DROP POLICY IF EXISTS "room_planner_projects_delete" ON public.room_planner_projects;
CREATE POLICY "room_planner_projects_delete"
  ON public.room_planner_projects
  FOR DELETE
  TO authenticated
  USING (public.has_room_planner_access());

COMMENT ON TABLE public.room_planner_projects IS
  'Projetos 2D/3D persistentes do módulo RoomPlanner, compartilhados entre todos os usuários autenticados com acesso ao ERP.';
