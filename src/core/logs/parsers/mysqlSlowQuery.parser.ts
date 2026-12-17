import type { LogEntry, LogParseIssue, LogParser, LogParseResult } from './types';

export const MYSQL_SLOW_QUERY_FORMAT = 'mysql-slow-query';
export const MYSQL_SLOW_QUERY_NAME = 'MySQL / Slow Query Log';

const timeMarker = /^# Time:/u;
const userMarker = /^# User@Host:/u;
const metricsMarker = /^# Query_time:/u;
const timeHeader = /^# Time:[ \t]+((\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2}))$/u;
const userHeader = /^# User@Host:[ \t]+(\S.*?)[ \t]+Id:[ \t]+(\d{1,20})$/u;
const metricHeader = /^# Query_time:[ \t]+(\d{1,16})\.(\d{1,6})[ \t]+Lock_time:[ \t]+(\d{1,16})\.(\d{1,6})[ \t]+Rows_sent:[ \t]+(\d{1,20})[ \t]+Rows_examined:[ \t]+(\d{1,20})(?:[ \t]+Thread_id:[ \t]+\d{1,20}(?:[ \t]+.*)?)?$/u;
// MySQL writes optional generated IDs before its mandatory execution timestamp.
const setTimestamp = /^SET[ \t]+(?:(?:last_insert_id|insert_id)=-?\d{1,20},[ \t]*){0,2}timestamp=(\d{1,16});$/iu;
const useDatabase = /^use[ \t]+([^;\r\n]+);$/iu;

function bannerLength(lines: readonly string[], i: number): number {
  const banner = lines[i]?.trim() ?? '';
  return banner.endsWith('started with:') && banner.includes(', Version: ')
    && /^Tcp port:\s*\d+(?:,\s*Named Pipe:|\s+Unix socket:)/iu.test(lines[i + 1]?.trim() ?? '')
    && /^Time\s+Id\s+Command\s+Argument$/u.test(lines[i + 2]?.trim() ?? '') ? 3 : 0;
}

function isBoundary(raw: string, next: string | undefined, atSampleEnd: boolean): boolean {
  const line = raw.trim();
  const after = next?.trim() ?? '';
  // A standalone SQL comment mentioning Time is not an event boundary.
  return timeMarker.test(line) && (
    userMarker.test(after)
    || (timeHeader.test(line) && metricsMarker.test(after))
    || (timeHeader.test(line) && !after && atSampleEnd)
  );
}

type Span = { start: number; end: number; banner: boolean };

function* spans(lines: readonly string[]): Generator<Span> {
  let start = 0;
  let i = 0;
  while (i < lines.length) {
    const startup = bannerLength(lines, i);
    const boundary = isBoundary(lines[i], lines[i + 1], i + 2 >= lines.length);
    if (startup || boundary) {
      if (i > start) yield { start, end: i, banner: false };
      if (startup) {
        yield { start: i, end: i + startup, banner: true };
        i += startup;
        start = i;
        continue;
      }
      start = i;
    }
    i++;
  }
  if (start < lines.length) yield { start, end: lines.length, banner: false };
}

function readHeader(lines: readonly string[], start: number) {
  const time = timeHeader.exec(lines[start]?.trim() ?? '');
  const userLine = lines[start + 1]?.trim() ?? '';
  const user = userLine.length <= 4096 ? userHeader.exec(userLine) : null;
  const metrics = metricHeader.exec(lines[start + 2]?.trim() ?? '');
  if (!time || !user || !metrics) return null;

  const [, sourceTimestamp, clock, fraction = '', offset] = time;
  const wallTime = clock + '.' + fraction.padEnd(3, '0').slice(0, 3);
  const local = new Date(wallTime + 'Z');
  const utc = new Date(wallTime + offset);
  if (!Number.isFinite(local.getTime()) || local.toISOString() !== wallTime + 'Z'
    || !Number.isFinite(utc.getTime()) || utc.getUTCFullYear() < 0 || utc.getUTCFullYear() > 9999) return null;

  const [, querySeconds, queryFraction, lockSeconds, lockFraction, sent, examined] = metrics;
  const queryTimeUs = Number(querySeconds) * 1_000_000 + Number(queryFraction.padEnd(6, '0'));
  const lockTimeUs = Number(lockSeconds) * 1_000_000 + Number(lockFraction.padEnd(6, '0'));
  const rowsSent = Number(sent);
  const rowsExamined = Number(examined);
  if (![queryTimeUs, lockTimeUs, rowsSent, rowsExamined].every(Number.isSafeInteger)) return null;

  let sqlStart = start + 3;
  const database = useDatabase.exec(lines[sqlStart]?.trim() ?? '')?.[1] ?? null;
  if (database !== null) sqlStart++;
  const setup = setTimestamp.exec(lines[sqlStart]?.trim() ?? '');
  if (!setup || !Number.isSafeInteger(Number(setup[1]))) return null;
  sqlStart++;
  return {
    timestamp: utc.toISOString(),
    sqlStart,
    metadata: {
      sourceTimestamp,
      userHost: user[1],
      threadId: user[2],
      database,
      queryStartEpochSeconds: Number(setup[1]),
      queryTimeUs,
      lockTimeUs,
      rowsSent,
      rowsExamined,
    },
  };
}

function readRecord(lines: readonly string[], start: number, end: number) {
  const header = readHeader(lines, start);
  if (!header || header.sqlStart >= end) return null;
  let sqlEnd = end;
  while (sqlEnd > header.sqlStart && !lines[sqlEnd - 1].trim()) sqlEnd--;
  if (header.sqlStart >= sqlEnd || !lines.slice(header.sqlStart, sqlEnd).some((line) => line.trim() && line.trim() !== ';')) {
    return null;
  }
  return { ...header, sqlEnd, metadata: { ...header.metadata, endLineNumber: sqlEnd } };
}

/** The bounded detector sample can end inside the SQL of the final event. */
export function countMysqlSlowQuerySampleMatches(lines: readonly string[], byteSampleTruncated = false): number {
  let matched = 0;
  let bannerLines = 0;
  for (const { start, end, banner } of spans(lines)) {
    if (banner) {
      bannerLines += end - start;
      continue;
    }
    const record = readRecord(lines, start, end);
    if (record && (end === lines.length || lines[record.sqlEnd - 1].trimEnd().endsWith(';'))) {
      matched += end - start;
    } else if (byteSampleTruncated && end === lines.length) {
      const header = readHeader(lines, start);
      if (header?.sqlStart === end) matched += end - start;
    }
  }
  return matched > 0 ? matched + bannerLines : 0;
}

export function parseMysqlSlowQueryText(content: string): LogParseResult {
  const lines = content.replace(/^\uFEFF/u, '').split(/\r\n|\n|\r/u);
  const entries: LogEntry[] = [];
  const issues: LogParseIssue[] = [];
  let totalNonEmptyLines = 0;
  for (const line of lines) if (line.trim()) totalNonEmptyLines++;
  for (const { start, end, banner } of spans(lines)) {
    if (banner) continue;
    const record = readRecord(lines, start, end);
    if (!record || !lines[record.sqlEnd - 1].trimEnd().endsWith(';')) {
      for (let i = start; i < end; i++) {
        const raw = lines[i];
        if (raw.trim()) issues.push({ lineNumber: i + 1, raw, reason: 'Unrecognized or incomplete MySQL slow-query record' });
      }
      continue;
    }
    const { timestamp, sqlStart, sqlEnd, metadata } = record;
    const message = lines.slice(sqlStart, sqlEnd).join('\n');
    entries.push({
      format: MYSQL_SLOW_QUERY_FORMAT,
      lineNumber: start + 1,
      timestamp,
      level: 'SLOW',
      message,
      raw: lines.slice(start, sqlEnd).join('\n'),
      metadata: {
        ...metadata,
        statementKind: /^# administrator command:/u.test(message.trimStart()) ? 'administrator-command' : 'sql',
      },
    });
  }

  return { format: MYSQL_SLOW_QUERY_FORMAT, entries, issues, totalNonEmptyLines };
}


type SlowQueryLine = { raw: string; line: number; byte: number };

type SlowQueryReaderOptions = {
  maxPreviewChars: number;
  maxIssueChars: number;
  remainingIssues(): number;
  matchesSqlLine?(raw: string): boolean;
  onRecord(record: { entry: LogEntry; byte: number; nonEmptyLines: number; sqlMatched: boolean }): void;
  onInvalid(nonEmptyLines: number, issues: LogParseIssue[]): void;
  onBanner(): void;
};

/** Keep only a small lookahead, the pending header and bounded previews. */
export function createMysqlSlowQueryRecordReader(options: SlowQueryReaderOptions) {
  const lookahead: SlowQueryLine[] = [];
  let pending: ReturnType<typeof begin> | undefined;
  const reason = 'Unrecognized or incomplete MySQL slow-query record';

  function begin({ line, byte }: SlowQueryLine) {
    return {
      line, byte, lines: 0, nonEmpty: 0, lastNonEmptyLine: line,
      headerLines: [] as string[],
      header: undefined as ReturnType<typeof readHeader> | undefined,
      issues: [] as LogParseIssue[],
      issueLimit: options.remainingIssues(),
      raw: '', rawEnd: 0, rawLength: 0,
      sql: '', sqlEnd: 0, sqlLength: 0, sqlLines: 0,
      hasSql: false, terminated: false, administrator: false, sqlMatched: false,
    };
  }

  function flush() {
    const record = pending;
    pending = undefined;
    if (!record?.nonEmpty) return;
    if (!record.header || !record.hasSql || !record.terminated) {
      options.onInvalid(record.nonEmpty, record.issues);
      return;
    }
    const previewTruncated = record.rawEnd > options.maxPreviewChars || record.sqlEnd > options.maxPreviewChars;
    options.onRecord({
      byte: record.byte, nonEmptyLines: record.nonEmpty, sqlMatched: record.sqlMatched,
      entry: {
        format: MYSQL_SLOW_QUERY_FORMAT,
        lineNumber: record.line,
        timestamp: record.header.timestamp,
        level: 'SLOW',
        message: record.sql.slice(0, record.sqlEnd),
        raw: record.raw.slice(0, record.rawEnd),
        metadata: {
          ...record.header.metadata,
          endLineNumber: record.lastNonEmptyLine,
          statementKind: record.administrator ? 'administrator-command' : 'sql',
          ...(previewTruncated ? { previewTruncated: true } : {}),
          ...(record.sqlEnd > options.maxPreviewChars ? { sqlPreviewTruncated: true } : {}),
        },
      },
    });
  }

  function append(item: SlowQueryLine) {
    if (!pending) pending = begin(item);
    const record = pending;
    const { raw, line } = item;
    const trimmed = raw.trim();
    const prefix = record.lines > 0 ? '\n' : '';
    record.lines++;
    record.rawLength += prefix.length + raw.length;
    if (record.raw.length < options.maxPreviewChars) {
      record.raw += prefix + raw.slice(0, options.maxPreviewChars - record.raw.length - prefix.length);
    }
    if (trimmed) {
      record.nonEmpty++;
      record.lastNonEmptyLine = line;
      record.rawEnd = record.rawLength;
      if (record.issues.length < record.issueLimit) {
        record.issues.push({ lineNumber: line, raw: raw.slice(0, options.maxIssueChars), reason });
      }
    }

    if (record.header === undefined) {
      // No header field supported here requires more than this prefix.
      record.headerLines.push(raw.length <= 8192 ? raw : '');
      const required = useDatabase.test(record.headerLines[3]?.trim() ?? '') ? 5 : 4;
      if (record.headerLines.length === required) {
        record.header = readHeader(record.headerLines, 0);
        record.headerLines = [];
      }
      return;
    }
    if (!record.header) return;
    if (!record.sqlMatched && options.matchesSqlLine) record.sqlMatched = options.matchesSqlLine(raw);

    const sqlPrefix = record.sqlLines++ > 0 ? '\n' : '';
    record.sqlLength += sqlPrefix.length + raw.length;
    if (record.sql.length < options.maxPreviewChars) {
      record.sql += sqlPrefix + raw.slice(0, options.maxPreviewChars - record.sql.length - sqlPrefix.length);
    }
    if (trimmed) {
      if (!record.hasSql && trimmed !== ';') {
        record.hasSql = true;
        record.administrator = /^# administrator command:/u.test(trimmed);
      }
      record.terminated = trimmed.endsWith(';');
      record.sqlEnd = record.sqlLength;
    }
  }

  function consume(final: boolean) {
    const item = lookahead[0];
    const sample = lookahead.map((line) => line.raw);
    if (bannerLength(sample, 0)) {
      flush();
      lookahead.splice(0, 3);
      options.onBanner();
      return;
    }
    if (isBoundary(item.raw, sample[1], final && lookahead.length <= 2)) flush();
    lookahead.shift();
    // Blank lines between spans are not part of the next record's anchor.
    if (pending || item.raw.trim()) append(item);
  }

  return {
    push(raw: string, line: number, byte: number) {
      lookahead.push({ raw, line, byte });
      if (lookahead.length >= 3) consume(false);
    },
    finish() {
      while (lookahead.length > 0) consume(true);
      flush();
    },
  };
}


export const mysqlSlowQueryParser: LogParser = {
  format: MYSQL_SLOW_QUERY_FORMAT,
  // No physical line is an independent event in this format.
  parseLine: () => null,
  parseText: parseMysqlSlowQueryText,
};
