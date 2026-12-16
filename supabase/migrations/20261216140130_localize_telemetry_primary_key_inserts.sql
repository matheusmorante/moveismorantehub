-- Mantém o UUID e todos os IDs existentes. Somente os novos lotes de
-- telemetria passam a gravar chaves próximas na árvore B (RFC 9562 §5.7).
-- Reversão: ALTER TABLE public.supabase_telemetry ALTER COLUMN id SET DEFAULT pg_catalog.gen_random_uuid();
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '5s';
SET LOCAL search_path = pg_catalog;

DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute a
    JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    JOIN pg_index i ON i.indrelid = a.attrelid AND i.indisprimary
    WHERE a.attrelid = 'public.supabase_telemetry'::regclass
      AND a.attname = 'id' AND a.atttypid = 'uuid'::regtype
      AND pg_get_expr(d.adbin, d.adrelid) = 'gen_random_uuid()'
      AND i.indisvalid AND i.indnkeyatts = 1 AND i.indkey[0] = a.attnum
  ) THEN
    RAISE EXCEPTION 'Chave de public.supabase_telemetry divergente da versão revisada';
  END IF;
END;
$guard$;

-- 48 bits de tempo Unix em ms + versão 7 + os 19 hexadecimais finais
-- de um UUID aleatório (74 bits aleatórios e os 2 bits de variante).
ALTER TABLE public.supabase_telemetry ALTER COLUMN id SET DEFAULT (
  lpad(to_hex(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint), 12, '0')
  || '7' || substr(replace(gen_random_uuid()::text, '-', ''), 14)
)::uuid;
