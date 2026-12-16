-- The daily sync refreshes last_seen_at, last_sync_id and updated_at even
-- when the catalog is unchanged. Leave room for one replacement per live
-- tuple as pages fill naturally. Do not rebuild the heap or its GIN index.
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class AS c
    WHERE c.oid = 'public.ncms'::pg_catalog.regclass
      AND c.relkind = 'r'
      AND c.relrowsecurity
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.unnest(c.reloptions) AS opt
        WHERE opt LIKE 'fillfactor=%'
      )
  ) OR (SELECT pg_catalog.md5(p.prosrc)
        FROM pg_catalog.pg_proc AS p
        WHERE p.oid = 'public.apply_ncm_catalog_sync(uuid)'::pg_catalog.regprocedure)
        IS DISTINCT FROM '91aa8017b8827f6871a6a84fbec39b83' THEN
    RAISE EXCEPTION 'Review NCM table layout and sync behavior before reserving page space';
  END IF;
END;
$preflight$;

ALTER TABLE public.ncms SET (fillfactor = 50);
