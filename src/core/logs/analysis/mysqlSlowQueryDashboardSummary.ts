import type { LogEntry } from '../parsers/types';
import { fingerprintMysqlSlowQuery } from './mysqlSlowQueryFingerprint';

const MAX_GROUPS = 1000;
const TOP_GROUPS = 25;

export const MYSQL_SLOW_BANDS = [
  { id: 'under1', label: '< 1 s', min: 0, max: 1_000_000 },
  { id: '1to5', label: '1–5 s', min: 1_000_000, max: 5_000_000 },
  { id: '5to15', label: '5–15 s', min: 5_000_000, max: 15_000_000 },
  { id: 'over15', label: '≥ 15 s', min: 15_000_000, max: Infinity },
] as const;
export type MysqlSlowBand = typeof MYSQL_SLOW_BANDS[number]['id'];
export const mysqlSlowBand = (us: number) => MYSQL_SLOW_BANDS.find(band => us >= band.min && us < band.max)?.id;
export function mysqlSlowGroupKey(entry: LogEntry): string | null {
  if (entry.metadata.statementKind !== 'sql' || entry.metadata.sqlPreviewTruncated) return null;
  const fingerprint = fingerprintMysqlSlowQuery(entry.message);
  return fingerprint ? JSON.stringify([typeof entry.metadata.database === 'string' ? entry.metadata.database : null, fingerprint]) : null;
}
export function validMysqlSlowGroupKey(value: string): boolean {
  if (value.length > 60_000) return false;
  try {
    const pair: unknown = JSON.parse(value);
    return Array.isArray(pair) && pair.length === 2 && (pair[0] === null || (typeof pair[0] === 'string' && pair[0].length <= 8192))
      && typeof pair[1] === 'string' && pair[1].length > 0 && pair[1].length <= 1024 && JSON.stringify(pair) === value;
  } catch { return false; }
}

type Group = {
  fingerprint: string; database: string | null; count: number;
  totalUs: bigint; maxUs: number; lineNumber: number; rowsExamined: bigint;
};

export interface MysqlSlowQueryRankingRow {
  fingerprint: string;
  database: string | null;
  count: number;
  totalUs: string;
  maxUs: number;
  lineNumber: number;
  rowsExamined: string;
}

export interface MysqlSlowQueryDashboardSummary {
  statements: number;
  totalUs: string;
  totalLockUs: string;
  rowsExamined: string;
  maxUs: number;
  maxLineNumber: number | null;
  groupedStatements: number;
  ungroupableStatements: number;
  overflowStatements: number;
  groups: number;
  groupLimit: number;
  ranking: MysqlSlowQueryRankingRow[];
  scanRanking: MysqlSlowQueryRankingRow[];
  durationBands: Record<MysqlSlowBand, number>;
  lockStatements: number;
  scanningStatements: number;
}

export class MysqlSlowQueryDashboardAggregator {
  private statements = 0;
  private durationBands: Record<MysqlSlowBand, number> = { under1: 0, '1to5': 0, '5to15': 0, over15: 0 };
  private lockStatements = 0;
  private scanningStatements = 0;
  private totalUs = 0n;
  private totalLockUs = 0n;
  private rowsExamined = 0n;
  private maxUs = 0;
  private maxLineNumber: number | null = null;
  private groupedStatements = 0;
  private ungroupableStatements = 0;
  private overflowStatements = 0;
  private readonly groups = new Map<string, Group>();

  add(entry: LogEntry) {
    const { statementKind, queryTimeUs, lockTimeUs, rowsExamined, database, sqlPreviewTruncated } = entry.metadata;
    if (statementKind !== 'sql' || typeof queryTimeUs !== 'number'
      || typeof lockTimeUs !== 'number' || typeof rowsExamined !== 'number') return;
    this.statements++;
    const band = mysqlSlowBand(queryTimeUs);
    if (band) this.durationBands[band]++;
    if (lockTimeUs > 0) this.lockStatements++;
    if (rowsExamined > 0) this.scanningStatements++;
    this.totalUs += BigInt(queryTimeUs);
    this.totalLockUs += BigInt(lockTimeUs);
    this.rowsExamined += BigInt(rowsExamined);
    if (this.maxLineNumber === null || queryTimeUs > this.maxUs) {
      this.maxUs = queryTimeUs;
      this.maxLineNumber = entry.lineNumber;
    }

    const fingerprint = sqlPreviewTruncated ? null : fingerprintMysqlSlowQuery(entry.message);
    if (!fingerprint) { this.ungroupableStatements++; return; }
    const schema = typeof database === 'string' ? database : null;
    const key = JSON.stringify([schema, fingerprint]);
    let group = this.groups.get(key);
    if (!group) {
      if (this.groups.size >= MAX_GROUPS) { this.overflowStatements++; return; }
      group = { fingerprint, database: schema, count: 0, totalUs: 0n, maxUs: queryTimeUs, lineNumber: entry.lineNumber, rowsExamined: 0n };
      this.groups.set(key, group);
    }
    this.groupedStatements++;
    group.count++;
    group.totalUs += BigInt(queryTimeUs);
    group.rowsExamined += BigInt(rowsExamined);
    if (queryTimeUs > group.maxUs) {
      group.maxUs = queryTimeUs;
      group.lineNumber = entry.lineNumber;
    }
  }

  result(): MysqlSlowQueryDashboardSummary {
    return {
      statements: this.statements, totalUs: this.totalUs.toString(), totalLockUs: this.totalLockUs.toString(),
      rowsExamined: this.rowsExamined.toString(), maxUs: this.maxUs, maxLineNumber: this.maxLineNumber,
      groupedStatements: this.groupedStatements, ungroupableStatements: this.ungroupableStatements,
      overflowStatements: this.overflowStatements, groups: this.groups.size, groupLimit: MAX_GROUPS,
      durationBands: { ...this.durationBands }, lockStatements: this.lockStatements, scanningStatements: this.scanningStatements,
      scanRanking: Array.from(this.groups.values()).sort((a, b) => a.rowsExamined === b.rowsExamined
        ? b.count - a.count || a.lineNumber - b.lineNumber : a.rowsExamined > b.rowsExamined ? -1 : 1)
        .slice(0, 5).map(group => ({ ...group, totalUs: group.totalUs.toString(), rowsExamined: group.rowsExamined.toString() })),
      ranking: Array.from(this.groups.values()).sort((a, b) => a.totalUs === b.totalUs
        ? b.count - a.count || a.lineNumber - b.lineNumber : a.totalUs > b.totalUs ? -1 : 1)
        .slice(0, TOP_GROUPS)
        .map((group) => ({ ...group, totalUs: group.totalUs.toString(), rowsExamined: group.rowsExamined.toString() })),
    };
  }
}
