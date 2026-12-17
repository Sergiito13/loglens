import type { LogEntry } from '../parsers/types';
import { fingerprintMysqlSlowQuery } from './mysqlSlowQueryFingerprint';

const MAX_GROUPS = 1000;
const TOP_GROUPS = 25;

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
}

export class MysqlSlowQueryDashboardAggregator {
  private statements = 0;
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
      ranking: Array.from(this.groups.values()).sort((a, b) => a.totalUs === b.totalUs
        ? b.count - a.count || a.lineNumber - b.lineNumber : a.totalUs > b.totalUs ? -1 : 1)
        .slice(0, TOP_GROUPS)
        .map((group) => ({ ...group, totalUs: group.totalUs.toString(), rowsExamined: group.rowsExamined.toString() })),
    };
  }
}
