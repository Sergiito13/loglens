# MySQL Slow Query Log

Phases 1 and 2 add detection and streaming import of the standard MySQL
8.0/8.4 slow query log written to `FILE`. Import as UTF-8 `.log` or `.txt`.
Import uses the shared worker with bounded chunks and keeps at most 25 preview
entries and 4,096 characters per preview field. Open the editor to search the
full SQL and filter by kind, recorded database, thread or minimum duration.
Selecting an event header shows the SQL preview and metrics in the inspector.
The dashboard ranks the first 1,000 recognized groups by accumulated time;
totals still include all valid SQL statements, even when the ranking is partial.
Admin commands are counted separately. Click a ranking row's line button to
open its slowest occurrence. The 1 MiB physical-line limit still applies.
Counts separate parsed lines, invalid lines, startup banners and slow events.
The detector checks the event structure, not the filename. The parser groups
multiline SQL under its original line number, retains the native timestamp
and raw record (with normalized line endings), and reports malformed records.
Durations are stored as integer microseconds; rows and thread IDs are not
rounded. The optional schema is the explicitly recorded `use` context,
not an inferred database for later records.

Supported: standard headers, the optional `log_slow_extra` suffix, the
generated `SET` line, and native startup banners. Administrative commands
are marked separately. The header date is not the start of execution; keep
the generated query start epoch separate. A truncated SQL record without the
native final semicolon is reported, not counted as a complete event.

Out of scope: MariaDB, TABLE exports, short format, General Query Log, and
customized formats. SQL is untrusted text; it is never executed. It may
contain sensitive values, so test fixtures are synthetic and intake stays local.

Roadmap: (1) detection and parser; (2) streaming import in the worker;
(3) editor and navigation; (4) performance dashboard and query grouping;
(5) end-to-end/large-volume validation and activation.

[MySQL reference manual](https://dev.mysql.com/doc/refman/8.4/en/slow-query-log.html)
· [MySQL 8.4 FILE writer](https://github.com/mysql/mysql-server/blob/8.4/sql/log.cc)
