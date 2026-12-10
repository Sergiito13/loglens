import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import type { EditorAdapter } from './adapters/types';
import { inspectLogLine } from './inspectLine';
import type { ExplorerLine } from './types';

const nginx = getEditorAdapter('nginx-error');
const prefix = '2026/11/04 09:00:11 [error] 1500#3: *10011 ';
const message = 'connect() failed, client: 192.0.2.1, server: example.com, request: "GET /api/users HTTP/1.1", upstream: "http://127.0.0.1:8080/api/users", host: "example.com"';
const row = (text: string, truncated = false): ExplorerLine => ({ number: 42, text, related: false, truncated });

const synthetic: EditorAdapter = {
  format: 'test-format', syntax: [], problems: [], filters: [],
  parser: {
    format: 'test-format',
    parseLine(raw, lineNumber) {
      if (!raw.startsWith('TRACE=')) return null;
      return { raw, lineNumber, format: 'test-format', timestamp: null, level: '', message: raw, metadata: { trace: raw.slice(6), cached: false, bytes: 0 } };
    },
  },
  classifyProblem: () => null,
  inspect(entry) {
    const trace = String(entry.metadata.trace);
    return { message: entry.message, fields: [
      { id: 'trace', label: 'Trace ID', value: trace },
      { id: 'cached', label: 'Cached', value: entry.metadata.cached },
      { id: 'bytes', label: 'Bytes', value: entry.metadata.bytes },
      { id: 'line', label: 'Line', value: entry.lineNumber },
    ], actions: [{ id: 'trace', label: 'Find trace', query: trace }] };
  },
};

describe('format-independent log inspector', () => {
  it('preserves the Nginx inspector metadata, badge and original message', () => {
    const data = inspectLogLine(row(prefix + message), nginx);
    expect(data?.badge).toEqual({ label: 'ERROR', kind: 'level-error' });
    expect(data?.message).toBe(message);
    expect(data?.fields.map(({ label, value }) => [label, value])).toEqual([
      ['Fecha', '2026-11-04 09:00:11'], ['PID', 1500], ['Hilo', 3], ['Conexión', 10011],
      ['Cliente', '192.0.2.1'], ['Solicitud', 'GET /api/users HTTP/1.1'],
      ['Upstream', 'http://127.0.0.1:8080/api/users'], ['Host', 'example.com'], ['Servidor', 'example.com'],
    ]);
  });
  it('exposes an exact backend filter beside Upstream without duplicating text search', () => {
    const data = inspectLogLine(row(prefix + message), nginx);
    expect(data?.fields.find((field) => field.id === 'upstream')?.backendEndpoint).toBe('127.0.0.1:8080');
    expect(data?.actions).toEqual([
      { id: 'client', label: 'Buscar IP en el archivo', query: '192.0.2.1' },
    ]);
  });
  it('keeps missing metadata and avoids empty search actions', () => {
    const data = inspectLogLine(row('2026/11/04 09:00:11 [notice] 1500#0: worker exited'), nginx);
    expect(data?.fields.find((field) => field.id === 'connection')?.value).toBeNull();
    expect(data?.fields.find((field) => field.id === 'client')?.value).toBeUndefined();
    expect(data?.fields.find((field) => field.id === 'upstream')?.backendEndpoint).toBeUndefined();
    expect(data?.actions).toEqual([]);
    expect(data?.badge?.label).toBe('NOTICE');
  });
  it('preserves quoted metadata containing commas', () => {
    const data = inspectLogLine(row(prefix + 'failed, request: "GET /a,b HTTP/1.1", host: "example.com"'), nginx);
    expect(data?.fields.find((field) => field.id === 'request')?.value).toBe('GET /a,b HTTP/1.1');
  });
  it('uses only the selected adapter with custom fields, actions and optional badge', () => {
    const data = inspectLogLine(row('TRACE=abc123'), synthetic);
    expect(data?.fields.map((field) => field.value)).toEqual(['abc123', false, 0, 42]);
    expect(data?.actions).toEqual([{ id: 'trace', label: 'Find trace', query: 'abc123' }]);
    expect(data?.badge).toBeUndefined();
    expect(inspectLogLine(row('TRACE=abc123'), nginx)).toBeNull();
    expect(inspectLogLine(row(prefix + message), synthetic)).toBeNull();
  });
  it('returns no interpretation for absent, invalid or partial records', () => {
    expect(inspectLogLine(null, nginx)).toBeNull();
    expect(inspectLogLine(row('invalid'), nginx)).toBeNull();
    expect(inspectLogLine(row(prefix + message), undefined)).toBeNull();
    const adapter = { ...nginx, parser: { ...nginx.parser, parseLine: () => { throw new Error('must not parse partial data'); } } };
    expect(inspectLogLine(row(prefix + message, true), adapter)).toBeNull();
  });
});
