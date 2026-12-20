import { describe, expect, it } from 'vitest';
import { createIisW3cLineReader, iisW3cParser } from './iisW3c.parser';
import { iisFields, iisSample } from './fixtures/iisW3cFixture';

describe('IIS W3C parser', () => {
  it('switches layouts, preserves physical line numbers and omits request queries from metadata', () => {
    const result = iisW3cParser.parseText!('\uFEFF' + iisSample);
    expect(result.entries.map(({ lineNumber }) => lineNumber)).toEqual([4, 7, 8]);
    expect(result.issues.map(({ lineNumber }) => lineNumber)).toEqual([9]);
    expect(result.entries[0]).toMatchObject({ message: 'GET /demo', metadata: { status: 404, substatus: 3, win32Status: 0, durationMs: 42 } });
    expect(result.entries[0].raw).toContain('token=do-not-export');
    expect(JSON.stringify(result.entries[0].metadata)).not.toContain('do-not-export');
    expect(result.entries[1]).toMatchObject({ timestamp: '2026-12-20T00:00:01Z', metadata: { path: '/café', durationMs: 300, substatus: 2, win32Status: 64 } });
    expect(result.entries[2].metadata).toEqual({ method: 'GET', path: '/ok', status: 200 });
  });
  it('does not inherit stale fields after an invalid declaration or across files', () => {
    const read = createIisW3cLineReader();
    const row = '2026-12-19 00:00:00 GET / - 200 0 0 0';
    expect(read(iisFields, 1).kind).toBe('ignored');
    expect(read(row, 2).kind).toBe('entry');
    expect(read('#Fields: foo', 3).kind).toBe('issue');
    expect(read(row, 4).kind).toBe('issue');
    expect(createIisW3cLineReader()(row, 1).kind).toBe('issue');
  });
  it('does not confuse absent and zero values', () => {
    const read = createIisW3cLineReader();
    read(iisFields, 1);
    expect(read('2026-12-19 00:00:00 GET / - 200 0 0 0', 2))
      .toMatchObject({ kind: 'entry', entry: { metadata: { durationMs: 0, substatus: 0, win32Status: 0 } } });
    expect(read('2026-12-19 00:00:00 GET / - - - overflow -4', 3))
      .toMatchObject({ kind: 'entry', entry: { metadata: { status: null, method: 'GET', path: '/' } } });
  });
});
