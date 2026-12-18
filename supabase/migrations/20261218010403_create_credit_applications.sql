BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.credit_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 150),
  cpf text CHECK (cpf IS NULL OR length(cpf) <= 20),
  rg text NOT NULL CHECK (length(btrim(rg)) BETWEEN 1 AND 40),
  birth_date date NOT NULL CHECK (birth_date <= CURRENT_DATE),
  birth_uf text NOT NULL CHECK (birth_uf ~ '^[A-Z]{2}$'),
  rg_uf text NOT NULL CHECK (rg_uf ~ '^[A-Z]{2}$'),
  mother_name text NOT NULL CHECK (length(btrim(mother_name)) BETWEEN 1 AND 150),
  sex text NOT NULL CHECK (length(btrim(sex)) BETWEEN 1 AND 40),
  marital_status text CHECK (marital_status IS NULL OR length(marital_status) <= 60),
  education_level text CHECK (education_level IS NULL OR length(education_level) <= 80),
  postcode text NOT NULL CHECK (length(btrim(postcode)) BETWEEN 1 AND 15),
  street text NOT NULL CHECK (length(btrim(street)) BETWEEN 1 AND 200),
  address_number text NOT NULL CHECK (length(btrim(address_number)) BETWEEN 1 AND 30),
  neighborhood text NOT NULL CHECK (length(btrim(neighborhood)) BETWEEN 1 AND 100),
  city text NOT NULL CHECK (length(btrim(city)) BETWEEN 1 AND 100),
  address_uf text NOT NULL CHECK (address_uf ~ '^[A-Z]{2}$'),
  complement text NOT NULL CHECK (length(btrim(complement)) BETWEEN 1 AND 150),
  residence_status text CHECK (residence_status IS NULL OR length(residence_status) <= 80),
  phone_1 text CHECK (phone_1 IS NULL OR length(phone_1) <= 30),
  phone_1_owner text CHECK (phone_1_owner IS NULL OR length(phone_1_owner) <= 150),
  phone_2 text CHECK (phone_2 IS NULL OR length(phone_2) <= 30),
  phone_2_owner text CHECK (phone_2_owner IS NULL OR length(phone_2_owner) <= 150),
  employment_status text CHECK (employment_status IS NULL OR length(employment_status) <= 80),
  occupation text NOT NULL CHECK (length(btrim(occupation)) BETWEEN 1 AND 120),
  company_name text CHECK (company_name IS NULL OR length(company_name) <= 150),
  income numeric(14,2) CHECK (income IS NULL OR income >= 0),
  has_bank_account boolean,
  bank_name text CHECK (bank_name IS NULL OR length(bank_name) <= 100),
  bank_branch text CHECK (bank_branch IS NULL OR length(bank_branch) <= 30)
);

CREATE INDEX credit_applications_created_at_idx ON public.credit_applications (created_at DESC, id DESC);
ALTER TABLE public.credit_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.credit_applications FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.credit_applications TO authenticated;
GRANT INSERT (full_name, cpf, rg, birth_date, birth_uf, rg_uf, mother_name, sex, marital_status,
  education_level, postcode, street, address_number, neighborhood, city, address_uf, complement,
  residence_status, phone_1, phone_1_owner, phone_2, phone_2_owner, employment_status,
  occupation, company_name, income, has_bank_account, bank_name, bank_branch)
  ON public.credit_applications TO anon, authenticated;
GRANT UPDATE (full_name, cpf, rg, birth_date, birth_uf, rg_uf, mother_name, sex, marital_status,
  education_level, postcode, street, address_number, neighborhood, city, address_uf, complement,
  residence_status, phone_1, phone_1_owner, phone_2, phone_2_owner, employment_status,
  occupation, company_name, income, has_bank_account, bank_name, bank_branch)
  ON public.credit_applications TO authenticated;

-- Uses the same persisted sales permissions as the ERP. RLS still applies to profiles/settings.
CREATE FUNCTION public.credit_applications_can(p_action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND p_action IN ('viewOrders', 'createEditOrders', 'deleteOrders') AND EXISTS (
    SELECT 1 FROM public.profiles AS profile
    LEFT JOIN public.settings AS settings ON settings.id = 'app'
    CROSS JOIN LATERAL (
      SELECT CASE WHEN cardinality(array_remove(COALESCE(profile.roles, ARRAY[]::text[]), 'pending')) > 0
        THEN array_remove(profile.roles, 'pending')
        WHEN profile.role IS NOT NULL AND profile.role <> 'pending' THEN ARRAY[profile.role]
        ELSE ARRAY[]::text[] END AS roles
    ) AS current_profile
    WHERE profile.id = (SELECT auth.uid()) AND (
      'administrator' = ANY(current_profile.roles)
      OR current_profile.roles && CASE
        WHEN settings.data -> 'rolePermissions' -> p_action IS NULL THEN ARRAY['manager']::text[]
        WHEN jsonb_typeof(settings.data -> 'rolePermissions' -> p_action) = 'array'
          THEN ARRAY(SELECT jsonb_array_elements_text(settings.data -> 'rolePermissions' -> p_action))
        ELSE ARRAY[]::text[] END
    )
  );
$$;
REVOKE ALL ON FUNCTION public.credit_applications_can(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.credit_applications_can(text) TO authenticated;

CREATE POLICY credit_applications_public_submit ON public.credit_applications
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY credit_applications_read ON public.credit_applications
  FOR SELECT TO authenticated USING ((SELECT public.credit_applications_can('viewOrders')));
CREATE POLICY credit_applications_update ON public.credit_applications
  FOR UPDATE TO authenticated USING ((SELECT public.credit_applications_can('createEditOrders')))
  WITH CHECK ((SELECT public.credit_applications_can('createEditOrders')));
CREATE POLICY credit_applications_delete ON public.credit_applications
  FOR DELETE TO authenticated USING ((SELECT public.credit_applications_can('deleteOrders')));

-- Search returns only list fields; details are requested separately on opening a record.
CREATE FUNCTION public.search_credit_applications(search_term text DEFAULT '')
RETURNS TABLE (id uuid, full_name text, phone_1 text, phone_2 text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT c.id, c.full_name, c.phone_1, c.phone_2, c.created_at
  FROM public.credit_applications AS c
  WHERE trim(COALESCE(search_term, '')) = ''
    OR position(public.immutable_unaccent(lower(trim(search_term))) IN public.immutable_unaccent(lower(c.full_name))) > 0
    OR (length(regexp_replace(search_term, '[^0-9]', '', 'g')) > 0 AND (
      position(regexp_replace(search_term, '[^0-9]', '', 'g') IN regexp_replace(COALESCE(c.phone_1, ''), '[^0-9]', '', 'g')) > 0
      OR position(regexp_replace(search_term, '[^0-9]', '', 'g') IN regexp_replace(COALESCE(c.phone_2, ''), '[^0-9]', '', 'g')) > 0
    ));
$$;
REVOKE ALL ON FUNCTION public.search_credit_applications(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_credit_applications(text) TO authenticated;
COMMIT;
