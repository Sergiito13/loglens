import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from './parseLogText';
import { POSTGRESQL_JSON_FORMAT, parsePostgresqlJsonLine } from './postgresqlJson.parser';
import { processLogFile } from '../processing/processLogFile';

const defaults = {
  timestamp: '2026-12-13 13:15:03.250 UTC',
  session_id: '693eaaa7.87',
  line_num: 4,
  error_severity: 'ERROR',
  state_code: '23505',
  message: 'duplicate key value violates unique constraint "orders_pkey"',
};

const pg = (fields: Record<string, unknown> = {}) => JSON.stringify({ ...defaults, ...fields });
const parse = (fields: Record<string, unknown>) => parsePostgresqlJsonLine(pg(fields), 7);

describe('PostgreSQL native jsonlog', () => {
  it('preserves escaped newlines as part of one physical record and maps structured fields', () => {
    const raw = '\uFEFF' + pg({
      statement: 'INSERT INTO orders\nVALUES (1)',
      detail: 'La clave ya existe.',
      dbname: 'orders',
      pid: 135,
      application_name: 'api',
      backend_type: 'client backend',
      unknown_field: 'future',
    });
    const parsed = parsePostgresqlJsonLine(raw, 21);
    expect(parsed).toMatchObject({
      format: POSTGRESQL_JSON_FORMAT, lineNumber: 21, raw, level: 'ERROR',
      timestamp: '2026-12-13T13:15:03.250Z', message: defaults.message,
      metadata: {
        sessionId: '693eaaa7.87', sessionLine: 4, sqlState: '23505', database: 'orders',
        pid: 135, applicationName: 'api', backendType: 'client backend',
        statement: 'INSERT INTO orders\nVALUES (1)', detail: 'La clave ya existe.',
      },
    });
    expect(parsed?.metadata).not.toHaveProperty('unknown_field');
  });

  it('does not require client information or a SQLSTATE for server events', () => {
    expect(parse({ state_code: undefined, error_severity: 'LOG', message: 'database system is ready to accept connections' }))
      .toMatchObject({ level: 'LOG', metadata: { sessionLine: 4 } });
    expect(parse({ error_severity: 'ERREUR' })?.level).toBe('ERREUR');
  });

  it.each([
    ['GMT', '2026-12-13T13:15:03.250Z'],
    ['+01', '2026-12-13T12:15:03.250Z'],
    ['+05:30', '2026-12-13T07:45:03.250Z'],
    ['-0330', '2026-12-13T16:45:03.250Z'],
    ['CST', '2026-12-13T13:15:03.250'],
    ['WEST', '2026-12-13T13:15:03.250'],
  ])('handles PostgreSQL time zone %s without guessing', (zone, timestamp) => {
    expect(parse({ timestamp: '2026-12-13 13:15:03.250 ' + zone })).toMatchObject({
      timestamp, metadata: { logTimezone: zone },
    });
  });

  it.each([
    { timestamp: '2026-02-30 14:15:03.250 UTC' },
    { timestamp: '2026-12-13 13:15:03.250 +01:60' },
    { session_id: 'session' }, { line_num: 0 }, { line_num: '1' },
    { error_severity: 'ERROR\n' }, { state_code: 'bad' }, { message: 20 },
  ])('rejects invalid structural fields: %j', (fields) => {
    expect(parse(fields)).toBeNull();
  });

  it('preserves physical line numbers and counts a malformed line separately', async () => {
    const input = '\uFEFF' + pg() + '\r\n\r\n{"invalid":\r\n' + pg({ line_num: 5, state_code: undefined });
    const detected = await detectFileFormat(new File([input], 'unrelated.log'));
    expect(detected).toMatchObject({ format: POSTGRESQL_JSON_FORMAT, matchedLines: 2, sampledLines: 3 });
    const parsed = parseLogText(input, POSTGRESQL_JSON_FORMAT);
    expect(parsed.entries.map((entry) => entry.lineNumber)).toEqual([1, 4]);
    expect(parsed.issues.map((issue) => issue.lineNumber)).toEqual([3]);
    const processed = await processLogFile(new File([input], 'unrelated.log'), { chunkSizeBytes: 19 });
    expect(processed).toMatchObject({ format: POSTGRESQL_JSON_FORMAT, parsedLines: 2, invalidLines: 1 });
  });

  it('uses the existing capped file sample without counting a cut-off record', async () => {
    const input = pg() + '\n' + pg({ message: 'café'.repeat(30_000) });
    expect(await detectFileFormat(new Blob([input]))).toMatchObject({
      format: POSTGRESQL_JSON_FORMAT, matchedLines: 1, sampledLines: 1,
    });
  });

  it('recognizes Docker JSON File without parsing it as this format', () => {
    const raw = '{"log":"PostgreSQL started\\n","stream":"stderr","time":"2026-12-13T13:15:03.250Z"}';
    expect(parsePostgresqlJsonLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).toBe('docker-json-file');
  });

  it.each([
    '{"timestamp":"2026-12-13T13:15:03.250Z","level":"error","message":"An app error"}',
    '2026-12-13 13:15:03.250 UTC,"user","orders",135',
    '2026-12-13 13:15:03.250 UTC [135] ERROR: duplicate key',
  ])('does not infer PostgreSQL from other JSON or text formats', (line) => {
    expect(detectLogFormat(line).format).toBe('unknown');
  });

  it('distinguishes Cloudflare and rejects a mixed sample', () => {
    const cloudflare = JSON.stringify({
      RayID: '99aad9fc9a580a44', EdgeStartTimestamp: '2026-12-13T13:15:03.250Z',
      ClientRequestHost: 'example.com', ClientRequestMethod: 'GET', ClientRequestPath: '/', EdgeResponseStatus: 200,
    });
    expect(detectLogFormat(cloudflare).format).toBe('cloudflare-http');
    expect(detectLogFormat(pg() + '\n' + cloudflare).format).toBe('unknown');
    expect(detectLogFormat('[' + pg() + ']').format).toBe('unknown');
  });
});
