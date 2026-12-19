import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import type { EditorFilterDefinition } from './adapters/types';
import { compileEditorFilters, editorQueryKey, hasEditorFilters, updateEditorFilter } from './filters';
import type { LogEntry } from '../logs/parsers/types';
import type { EditorQuery } from './types';

const nginx = getEditorAdapter('nginx-error');
const entry: LogEntry = { lineNumber: 1, format: 'example', timestamp: null, level: 'warn', raw: '', message: '', metadata: { status: 503, cached: false } };
const filters: readonly EditorFilterDefinition[] = [
  {
    id: 'status', label: 'HTTP', allLabel: 'All statuses',
    options: [{ value: '5xx', label: '5xx' }, { value: '2xx', label: '2xx' }],
    matches: (row, value) => Math.floor(Number(row.metadata.status) / 100) === Number(value[0]),
  },
  {
    id: 'cache', label: 'Cache', allLabel: 'All cache states',
    options: [{ value: 'hit', label: 'HIT' }, { value: 'miss', label: 'MISS' }],
    matches: (row, value) => row.metadata.cached === (value === 'hit'),
  },
];

describe('format-specific editor filters', () => {
  it('preserves the Nginx severity options and exact matching', () => {
    expect(nginx.filters.map((filter) => filter.id)).toEqual(['severity']);
    expect(nginx.filters[0].allLabel).toBe('Severidad: todas');
    expect(nginx.filters[0].options.map((option) => option.value)).toEqual(['critical', 'debug', 'info', 'notice', 'warn', 'error', 'crit', 'alert', 'emerg']);
    expect(compileEditorFilters(nginx.filters, { severity: 'warn' }).every((matches) => matches(entry))).toBe(true);
    expect(compileEditorFilters(nginx.filters, { severity: 'error' }).every((matches) => matches(entry))).toBe(false);
  });
  it('sets and clears individual filters without mutating the previous query', () => {
    const original = { status: '5xx' };
    const next = updateEditorFilter(original, 'cache', 'miss');
    expect(original).toEqual({ status: '5xx' });
    expect(next).toEqual({ status: '5xx', cache: 'miss' });
    expect(updateEditorFilter(next, 'cache', 'hit')).toEqual({ status: '5xx', cache: 'hit' });
    expect(updateEditorFilter(next, 'status', '')).toEqual({ cache: 'miss' });
    expect(updateEditorFilter(original, 'status', '')).toEqual({});
    expect(hasEditorFilters(next)).toBe(true);
    expect(hasEditorFilters({})).toBe(false);
  });
  it('applies multiple independent metadata predicates with AND semantics', () => {
    const predicates = compileEditorFilters(filters, { status: '5xx', cache: 'miss' });
    expect(predicates.every((matches) => matches(entry))).toBe(true);
    expect(predicates.every((matches) => matches({ ...entry, metadata: { status: 503, cached: true } }))).toBe(false);
    expect(predicates.every((matches) => matches({ ...entry, metadata: { status: 200, cached: false } }))).toBe(false);
    expect(predicates.every((matches) => matches({ ...entry, metadata: {} }))).toBe(false);
  });
  it('supports adapters with no filters and queries with no active selections', () => {
    expect(compileEditorFilters([], {})).toEqual([]);
    expect(compileEditorFilters(filters, {})).toEqual([]);
  });
  it('rejects unknown filters and invalid selections instead of silently ignoring them', () => {
    expect(() => compileEditorFilters(nginx.filters, { status: '5xx' })).toThrow();
    expect(() => compileEditorFilters(nginx.filters, { severity: 'FATAL' })).toThrow();
    expect(() => compileEditorFilters(filters, { cache: '' })).toThrow();
    expect(() => compileEditorFilters([], { cache: 'miss' })).toThrow();
  });
  it('uses the same cache key for equivalent queries regardless of order or text case', () => {
    const query: EditorQuery = { mode: 'all', text: ' ERROR ', filters: { status: '5xx', cache: 'miss' } };
    expect(editorQueryKey(query)).toBe(editorQueryKey({ mode: 'all', text: 'error', filters: { cache: 'miss', status: '5xx' } }));
  });
  it('separates cache entries for different modes, searches or filter selections', () => {
    const query: EditorQuery = { mode: 'all', text: 'error', filters: { status: '5xx', cache: 'miss' } };
    const keys = [query, { ...query, mode: 'related' as const }, { ...query, text: 'warn' }, { ...query, filters: { status: '2xx', cache: 'miss' } }, { ...query, filters: {} }].map(editorQueryKey);
    keys.push(editorQueryKey({ ...query, backendEndpoint: 'api.example.com:8080' }), editorQueryKey({ ...query, backendEndpoint: 'api.example.com:8081' }));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
