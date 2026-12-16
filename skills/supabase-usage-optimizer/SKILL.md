---
name: supabase-usage-optimizer
description: Investigate and reduce measured Supabase consumption in MoranteHub. Apply to disk I/O, temporary blocks, memory commitment and swap, query load, connections, request volume, or egress; preserve result semantics and project authorization.
metadata:
  short-description: Investigate and apply safe Supabase optimizations
---

# Supabase Usage Optimizer — MoranteHub

Use this skill for evidence-based investigations and changes that reduce resource use in the existing operational Supabase project. Read the applicable rules in `AGENTS.md`, especially §§7, 13, 17, 24, and 25, plus `rules/supabase/supabase-consumption.yml`, `docs/testing/SUPABASE_REMOTE_TEST_POLICY.md`, and the current entries in `docs/auditorias/roadmap-otimizacao-consumo-supabase.md`.

The user authorized the scheduled MoranteHub consumption automation to apply safe, evidence-backed optimizations. Keep that authorization inside the limits below. Do not treat this skill as permission to upgrade compute, change billing or pool settings, alter business behavior, or perform data writes.

## Investigate

1. Confirm the operational project ref is `hkoxhourxwlddgsfdgws`. Use the connected Supabase tools and bounded, read-only sources available for that project. Never use Supabase Local, a local database, Docker, Supabase CLI, or `npm run advisors`.
2. Check the latest roadmap evidence before querying. Prefer Supabase Usage and Database Observability metrics, Query Performance, aggregate `pg_stat_statements` counters, and code-level call paths. Do not query the Logs Explorer, `query_logs`, log APIs, or CLI logs during scheduled runs. Do not repeat broad diagnostics or poll the same range.
   For routine samples of known fingerprints, read the needed counters from `extensions.pg_stat_statements(false)`. Keep the database and fingerprint filters in SQL. Retrieve SQL text only in a bounded diagnostic when a specific unknown fingerprint needs identification.
   For temporary files, compare changes in `pg_stat_database.temp_bytes` and `temp_files` with changes in tracked temporary blocks over the same window. Check resets and evictions. Use SCE-458 as the baseline for the managed exporter. A gap alone cannot identify a writer. Reuse the recorded evidence unless a new observation is needed. Do not schedule high-frequency activity sampling.
   Include the audit's own queries in that comparison. For aggregate diagnostics over wide JSONB, filter and bound the input, then decode and aggregate one row at a time. Avoid a `MATERIALIZED` CTE of expanded payloads. When several expressions need the same decoded value, use a lateral subquery such as `CROSS JOIN LATERAL (SELECT o.order_data #> '{}'::text[] AS body OFFSET 0) AS payload`. Keep only narrow fields in any retained intermediate set. Check temporary reads and writes in the bounded plan before reusing it. See SCE-465.
   When migration metadata is available, check the relevant versions and names and the latest entries without sorting or transferring every historical SQL body. Always review the complete migration being applied and the definitions of affected objects.
3. Treat disk throughput, IOPS, temp blocks, shared reads, query execution time, request count, response bytes/egress, physical RAM, swap, memory commitment, and connection count as separate measures. Compare equivalent time windows and identify sampled or cumulative data as such. Never claim a billing reduction from application counters alone.
4. Identify the SQL/RPC fingerprint and its actual ERP, app, catalog, API, or Edge Function callers before proposing a change. Review filters, selected columns, ordering, pagination, aggregation, joins, repeated subscriptions, batching, cache scope/invalidation, RLS, and offline behavior. For a query candidate, prefer an estimated plan or other bounded evidence; do not run an unbounded `EXPLAIN ANALYZE` on production.
5. State a specific cause supported by evidence, the expected reduction by resource category, the measurement limits, and a rollback path. If the source, benefit, permissions, or result equivalence cannot be established, do not apply a guess.

## Apply within the automation's authorization

The automation may make the smallest complete, reversible optimization when all of these are true:

- The current evidence identifies unnecessary work, such as duplicate reads, over-wide projections, N+1 requests, server-side filters missing before pagination, or repeated refreshes whose unaffected scopes can remain cached.
- Existing results, ordering, filters, ownership, RLS, required freshness, offline behavior, and error handling can be preserved. Prove the relevant callers and ERP/mobile parity before changing shared access paths.
- Expected benefit is specific and does not move comparable work or bytes into another client or service. A reduction in calls alone is not proof of reduced egress, disk I/O, CPU, or memory.
- The change has a clear rollback and its validation stays within the repository's testing and remote database rules.

For SQL or schema work, add an index/RPC only when a query plan and workload evidence support the tradeoff, including extra storage and write I/O. Follow `AGENTS.md` §13 exactly: review the full SQL, verify the project ref and remote migration history, check preconditions/compatibility, change only `public`, apply the required migration to the existing operational project, and verify the postcondition. The existing authorization covers necessary DDL for this explicitly requested optimization automation. It does not authorize DML, fixtures, cleanup, `DROP`, `TRUNCATE`, broad RLS changes, new projects/branches/schemas, or data mutations.

For code changes in the approved scope, review the complete diff, run `git diff --check`, update the roadmap with evidence and exact changed files, then commit and push the completed optimization to `main`. The existing ERP deployment pipeline may run from that push. Never publish a mobile OTA update. Do not run tests unless the user explicitly asks; do not claim dynamic validation that was not performed.

## Stop and report instead of applying

Do not automatically change compute size, plan/billing, pool settings, connection limits, RLS/auth/ownership, business rules, cache freshness for price or stock, customer data, or any flow whose equivalence is uncertain. Do not add logging or scheduled log scans. Do not create synthetic data. When a safe fix is not supported by evidence, leave the code/database unchanged and report the candidate, evidence gap, expected impact, and the concrete approval or access needed.

## Record and report

When new evidence or a change exists, add one dated cycle to `docs/auditorias/roadmap-otimizacao-consumo-supabase.md` with symptom, source/window, root cause or evidence limit, files/objects changed, expected savings by separate metric, validation, status, and rollback. Avoid duplicating old findings when nothing material changed.

Report in Portuguese. Say what was observed, what was applied (if any), expected versus measured savings, deployment state, and remaining severe resource alerts. If no safe change was justified, say that directly rather than forcing an edit.
