# Managed postgres_exporter writing temporary files during statement statistics collection

Please investigate temporary I/O from the managed PostgreSQL metrics collector in the selected project. We have received Disk IO Budget and memory commitment warnings. Can you confirm the collector's temporary file volume per query and apply a targeted fix without raising the global memory limit?

## Observations on 16 December 2026

All times below are UTC. The backend was `postgres_exporter`, role `supabase_admin`, PID `1094` at the time of sampling. We took short read-only samples of activity during normal collection. We did not restart the collector or reset any counters.

| Time | Query ID | Observed activity |
| --- | --- | --- |
| 12:39:13.070771 | `5197431765113000632` | One `BuffileWrite` sample while collecting `total_queries` and `total_time_seconds` from statement statistics |
| 12:39:13.090386 through 12:39:13.383672 | `-8285757822602875730` | Six `BuffileWrite` samples during the query with `normalized_pg_stat_statements` |
| 12:39:13.429114 | `-8285757822602875730` | `BuffileRead` in the same query |

The database recorded three additional temporary files and 15,918,051 bytes between 12:39:12.819723 and 12:39:24.343932. At 12:34 and 12:37, similar windows each added three files and about 15.9 million bytes. The observed windows around 12:36:13 and 12:38:13 had other collector queries and no increase.

From 12:33:45 to 12:55:09, `pg_stat_database` went from 13,429 files and 58,300,939,118 bytes to 13,465 files and 58,493,206,299 bytes. The sum of `temp_blks_written` for the database in `pg_stat_statements(false)` stayed at 53,779. The statistics reset timestamp was unchanged and there were no evictions. Neither collector query ID appeared in the statement statistics sampled during the incident. The counters cover the whole database, so we cannot assign all 192,267,181 bytes to this PID from these samples alone.

## Requested investigation

1. Please correlate the PID, query IDs and timestamps with provider-side temporary file and disk throughput metrics. Our diagnostic session showed `work_mem = 2184 kB` and `log_temp_files = -1`. Please verify the actual collector session settings.
2. Could the numeric collector use `pg_stat_statements(false)` so it can aggregate calls and execution time without loading SQL text? A bounded aggregate for the current database with that option recorded zero temporary blocks on this project.
3. Could the classification query avoid materializing full query text multiple times or classify only the necessary entries? Please confirm whether [Supabase issue #52457](https://github.com/supabase/supabase/issues/52457) applies to this project and whether a fix is available.
4. Please compare temporary bytes per collection, disk I/O and memory before and after any collector change. We would like to retain monitoring coverage and avoid a project-wide increase in memory consumption.
