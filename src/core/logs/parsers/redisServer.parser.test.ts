import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { redisRows } from './fixtures/redisServerFixture';
import { parseRedisServerLine } from './redisServer.parser';

describe('Redis native server log', () => {
  it('preserves explicit level, PID, role, physical line and unzoned server wall clock', () => {
    const rows = redisRows.map((raw, index) => parseRedisServerLine(raw, index + 10)!);
    expect(rows.map(row => row.level)).toEqual(['NOTICE', 'VERBOSE', 'WARNING', 'DEBUG', 'NOTICE']);
    expect(rows.map(row => row.metadata.role)).toEqual(['M', 'C', 'S', 'X', 'M']);
    expect(rows[2]).toMatchObject({ lineNumber: 12, timestamp: '2026-12-25T10:00:02.020', raw: redisRows[2],
      metadata: { pid: '328', symbol: '#', roleName: 'Réplica' } });
    expect(parseRedisServerLine('\uFEFF' + redisRows[0], 1)?.raw).toBe('\uFEFF' + redisRows[0]);
  });

  it('validates actual dates, roles and symbols without inventing fields', () => {
    for (const raw of [
      '5:M 31 Feb 2026 10:00:00.000 # nonsense',
      '5:M 25 Ddd 2026 10:00:00.000 # nonsense',
      '5:M 25 Dec 2026 24:00:00.000 # nonsense',
      '5:Z 25 Dec 2026 10:00:00.000 # nonsense',
      '5:M 25 Dec 2026 10:00:00.000 + nonsense',
      '5:signal-handler (1766660000) Signal received',
      'Raw crash output',
    ]) expect(parseRedisServerLine(raw, 1), raw).toBeNull();
    expect(parseRedisServerLine('5:M 29 Feb 2024 10:00:00.000 # leap', 1)?.timestamp).toBe('2024-02-29T10:00:00.000');
  });

  it('detects native text by content and refuses mixed or unrelated formats', () => {
    expect(detectLogFormat(redisRows.join('\n')).format).toBe('redis-server');
    expect(detectLogFormat([redisRows[0], 'Dec 25 10:00:01 host redis[326]: notice'].join('\n')).format).not.toBe('redis-server');
    expect(detectLogFormat('{"time":"2026-12-25T10:00:00Z","msg":"redis"}').format).not.toBe('redis-server');
  });
});
