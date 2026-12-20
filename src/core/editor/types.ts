import type { NginxBackendFilter } from '../logs/analysis/nginxBackends';
import type { TableTimeRange } from '../logs/processing/tableTimeRange';
import type { NginxRoute } from '../logs/analysis/nginxRoutes';
import type { EditorLine } from './lineIndex';
import type { LaravelTrace } from './laravelTrace';
import type { LogEntry } from '../logs/parsers/types';
import type { EditorFilterValues, EditorInspection } from './adapters/types';
import type { LaravelExceptionIdentity } from '../logs/parsers/laravelException';

export type LaravelExceptionScope = LaravelExceptionIdentity & { level?: string };

/** Shared diagnostic context required by the explorer, regardless of format. */
export interface EditorProblemSummary {
  id: string;
  count: number;
  firstSeen: string | null;
  lastSeen: string | null;
}

export type EditorMode = 'related' | 'all';
export interface EditorQuery { mode: EditorMode; text: string; filters: EditorFilterValues; backendEndpoint?: string }
export interface ExplorerLine extends EditorLine { related: boolean; inspection?: EditorInspection }
export type EditorBlock = { kind: 'line'; row: ExplorerLine } | { kind: 'gap'; first: number; last: number };
export interface EditorPage { blocks: EditorBlock[]; offset: number; totalItems: number; pageSize: number; filtered: boolean; queryDensity: number[] | null }

export type EditorRequest =
  | { type: 'open'; file: File; formatId: string; problem: string | null; route?: NginxRoute; backend?: NginxBackendFilter; peakRange?: TableTimeRange; laravelException?: LaravelExceptionScope }
  | { type: 'page'; id: number; query: EditorQuery; offset: number; focusLine?: number }
  | { type: 'context'; id: number; first: number; count: number }
  | { type: 'trace'; id: number; line: number }
  | { type: 'mysqlRecord'; id: number; line: number };

export type EditorResponse =
  | { type: 'progress'; stage: 'index' | 'matches' | 'search'; bytes: number }
  | { type: 'ready'; lineCount: number; matchCount: number; density: number[] }
  | { type: 'page'; id: number; page: EditorPage }
  | { type: 'context'; id: number; lines: ExplorerLine[] }
  | { type: 'trace'; id: number; line: number; trace: LaravelTrace | null; error?: string }
  | { type: 'mysqlRecord'; id: number; line: number; record: LogEntry | null; error?: string }
  | { type: 'error'; id?: number; message: string };
