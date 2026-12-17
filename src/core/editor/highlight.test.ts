import { describe, expect, it } from 'vitest';
import { findEditorAdapter, getEditorAdapter } from './adapters/registry';
import type { EditorAdapter } from './adapters/types';
import { highlightLog } from './highlight';
import type { HighlightPiece } from './highlight';

const nginx = getEditorAdapter('nginx-error');
const log = '2026/11/04 09:00:11 [error] 1500#3: *10011 connect() failed, client: 192.0.2.1, request: "GET /api/users HTTP/1.1"';

function kindAt(pieces: readonly HighlightPiece[], offset: number): string | undefined {
  return pieces.find((piece) => piece.start <= offset && offset < piece.end)?.kind;
}

const synthetic: Pick<EditorAdapter, 'syntax' | 'problems'> = {
  syntax: [
    { pattern: /\b(HIGH|LOW)\b/, kind: (match) => `level-${match[1].toLowerCase()}` },
    { pattern: /\bID=\d+\b/, kind: 'id' },
  ],
  problems: [{ id: 'disk-fault', label: 'Disk fault', test: /disk full/i }],
};

describe('format-independent log highlighting', () => {
  it('preserves the existing Nginx token kinds', () => {
    const pieces = highlightLog(log, nginx, 'connection-failed', '');
    for (const [part, kind] of [
      ['2026/11/04', 'date'], ['[error]', 'level-error'], ['1500#3', 'id'],
      ['*10011', 'id'], ['192.0.2.1', 'ip'], ['GET', 'method'],
      ['/api/users', 'path'], ['connect() failed', 'problem'],
    ]) {
      const start = log.indexOf(part);
      expect(start).toBeGreaterThanOrEqual(0);
      for (let i = start; i < start + part.length; i++) expect(kindAt(pieces, i)).toBe(kind);
    }
  });

  it('gives literal search priority over the problem and syntax', () => {
    const pieces = highlightLog(log, nginx, 'connection-failed', 'FAILED');
    expect(kindAt(pieces, log.indexOf('connect()'))).toBe('problem');
    expect(kindAt(pieces, log.indexOf('failed'))).toBe('search');
    expect(kindAt(pieces, log.indexOf('[error]'))).toBe('level-error');
    const withoutProblem = highlightLog(log, nginx, undefined, '');
    expect(kindAt(withoutProblem, log.indexOf('connect()'))).toBeUndefined();
  });

  it('uses only the selected adapter rules, including format-specific severity', () => {
    const text = 'HIGH ID=42 DISK FULL [error] 192.0.2.1 LOW';
    const pieces = highlightLog(text, synthetic, 'disk-fault', '');
    expect(kindAt(pieces, text.indexOf('HIGH'))).toBe('level-high');
    expect(kindAt(pieces, text.indexOf('LOW'))).toBe('level-low');
    expect(kindAt(pieces, text.indexOf('ID=42'))).toBe('id');
    expect(kindAt(pieces, text.indexOf('DISK FULL'))).toBe('problem');
    expect(kindAt(pieces, text.indexOf('[error]'))).toBeUndefined();
    expect(kindAt(pieces, text.indexOf('192.0.2.1'))).toBeUndefined();
    expect(highlightLog(text, nginx, 'disk-fault', '').some((piece) => piece.kind === 'problem')).toBe(false);
  });

  it('treats query metacharacters literally and preserves every UTF-16 code unit', () => {
    const text = 'ñ 🔍 [a+b] A+B AAB\t<script>\r\n';
    const pieces = highlightLog(text, undefined, undefined, 'a+b');
    expect(pieces.filter((piece) => piece.kind === 'search').map((piece) => text.slice(piece.start, piece.end))).toEqual(['a+b', 'A+B']);
    expect(pieces.map((piece) => text.slice(piece.start, piece.end)).join('')).toBe(text);
    let cursor = 0;
    for (const piece of pieces) {
      expect(piece.start).toBe(cursor);
      expect(piece.end).toBeGreaterThan(piece.start);
      cursor = piece.end;
    }
    expect(cursor).toBe(text.length);
  });

  it('does not inherit or mutate lastIndex, and preserves regex flags', () => {
    const pattern = /disk/gi;
    pattern.lastIndex = 99;
    const config = { syntax: [{ pattern, kind: 'id' }], problems: [] };
    const text = 'DISK disk';
    const first = highlightLog(text, config, undefined, '');
    expect(first.filter((piece) => piece.kind === 'id')).toHaveLength(2);
    expect(highlightLog(text, config, undefined, '')).toEqual(first);
    expect(pattern.lastIndex).toBe(99);
  });

  it('ignores zero-length matches and handles empty and plain text', () => {
    const config = { syntax: [{ pattern: /(?=a)/, kind: 'id' }], problems: [] };
    expect(highlightLog('', config, undefined, '')).toEqual([]);
    expect(highlightLog('aa', config, undefined, '')).toEqual([{ start: 0, end: 2 }]);
    expect(highlightLog('plain', undefined, 'unknown', ' ')).toEqual([{ start: 0, end: 5 }]);
  });

  it('exposes the registered problem labels without requiring a supported format in the UI', () => {
    expect(findEditorAdapter('nginx-error')).toBe(nginx);
    expect(nginx.problems.find((problem) => problem.id === 'connection-failed')?.label).toBe('connect() failed');
    expect(findEditorAdapter('unsupported-format')).toBeUndefined();
    expect(() => getEditorAdapter('unsupported-format')).toThrow();
  });
});
