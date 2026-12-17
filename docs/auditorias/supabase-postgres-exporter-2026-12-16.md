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

## Follow-up on 17 December 2026

All times here are UTC. Please correlate both windows below. We made no changes to the collector or its settings.

- From 12:29:33.269595 to 12:37:44.840477, the database added 18 temporary files and 110,419,831 bytes (105.3 MiB). The sum of top-level `temp_blks_written` stayed at 72,882. There was no recorded statistics reset or eviction during the interval. A single filtered PostgreSQL log query found no temporary file size or exporter events for this window. The database counters alone cannot identify the owner of these 18 files.
- From 12:58:52.139591 to 12:59:23.916556, the database added three files and 18,747,930 bytes. The same statement counter remained at 72,882. Neither endpoint had an open file for PID 1094. During normal collection, a brief read-only sample of `pg_ls_tmpdir` found three distinct files whose [owner PID](https://www.postgresql.org/docs/17/storage-file-layout.html) was 1094. The backend was `postgres_exporter` as `supabase_admin`, started on 10 December at 13:06:15.204514 UTC. The active query IDs in that backend matched the two queries from 16 December.

| First and last observation within 12:59 UTC | Active query ID | Largest size observed for this file |
| --- | --- | ---: |
| 13.198491 s | `5197431765113000632` | 4,694,016 B |
| 13.254998 to 13.679174 s | `-8285757822602875730` | 7,324,258 B |
| 13.509602 to 13.679174 s | `-8285757822602875730` | 3,162,112 B |

The three per-file maxima add up to 15,180,386 bytes. This is a lower bound on the observed file sizes. Files could still grow between samples. The sum measures neither simultaneous usage nor final bytes written by each query. Please check the closed-file sizes and backend attribution for both intervals using provider-side data.

## Additional observation on 17 December 2026

All times in this section are UTC. The two windows below are separate.

- From 15:46:06.316230 to 15:55:25.560905, the database added 18 temporary files and 113,827,270 bytes (108.6 MiB). Top-level temporary blocks written stayed at 72,882 with no reset or eviction. A single filtered log lookup found no matching temporary file, PID, exporter or query ID events. Please check the file owners and closed-file sizes for this interval.
- At 16:59:13, two distinct files in the temporary directory belonged to the same `postgres_exporter` backend, PID 1094, during query `-8285757822602875730`. The first file was observed from 13.249727 to 13.725866 seconds into the minute and reached at least 7,526,788 bytes. The second was observed from 13.509596 to 13.725866 seconds and reached at least 3,571,712 bytes. Their observed maxima sum to 11,098,500 bytes (10.58 MiB). These sizes are lower bounds.

The database counters increased by three files and 19,306,119 bytes between 16:57:27.088151 and 16:59:43.463574. Top-level temporary blocks written were still 72,882. We can attribute the two open files to the collector. The remaining file and the earlier 108.6 MiB require separate attribution.

## Requested investigation

1. Please correlate the PID, query IDs and timestamps with provider-side temporary file and disk throughput metrics. Our diagnostic session showed `work_mem = 2184 kB` and `log_temp_files = -1`. Please verify the actual collector session settings.
2. Could the numeric collector use `pg_stat_statements(false)` so it can aggregate calls and execution time without loading SQL text? A bounded aggregate for the current database with that option recorded zero temporary blocks on this project.
3. Could the classification query avoid materializing full query text multiple times or classify only the necessary entries? Please confirm whether [Supabase issue #52457](https://github.com/supabase/supabase/issues/52457) applies to this project and whether a fix is available.
4. Please compare temporary bytes per collection, disk I/O and memory before and after any collector change. We would like to retain monitoring coverage and avoid a project-wide increase in memory consumption.
