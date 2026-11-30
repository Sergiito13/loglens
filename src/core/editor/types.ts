import type { NginxProblemId } from '../logs/analysis/nginxProblemPatterns';
import type { EditorLine } from './lineIndex';

export type EditorMode = 'related' | 'all';
export interface EditorQuery { mode: EditorMode; text: string; level: string }
export interface ExplorerLine extends EditorLine { related: boolean }
export type EditorBlock = { kind: 'line'; row: ExplorerLine } | { kind: 'gap'; first: number; last: number };
export interface EditorPage { blocks: EditorBlock[]; offset: number; totalItems: number; pageSize: number; filtered: boolean; queryDensity: number[] | null }

export type EditorRequest =
  | { type: 'open'; file: File; problem: NginxProblemId }
  | { type: 'page'; id: number; query: EditorQuery; offset: number }
  | { type: 'context'; id: number; first: number; count: number };

export type EditorResponse =
  | { type: 'progress'; stage: 'index' | 'matches' | 'search'; bytes: number }
  | { type: 'ready'; lineCount: number; matchCount: number; density: number[] }
  | { type: 'page'; id: number; page: EditorPage }
  | { type: 'context'; id: number; lines: ExplorerLine[] }
  | { type: 'error'; id?: number; message: string };
