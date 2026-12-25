import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from '../detection/detectLogFormat';
import { ASPNET_CORE_JSON_FORMAT, parseAspnetCoreJsonLine } from './aspnetCoreJson.parser';
import { parseLogText } from './parseLogText';
import nativeFixture from './fixtures/aspnet-core-native.jsonl?raw';

const baseline = {
  EventId: 2001,
  LogLevel: 'Information',
  Category: 'LogLens.Demo.Checkout',
  Message: 'Petición recibida',
};

function native(fields: Record<string, unknown> = {}) {
  return JSON.stringify({ ...baseline, ...fields });
}

const parse = (fields: Record<string, unknown> = {}) => parseAspnetCoreJsonLine(native(fields), 7);

const cloudflare = JSON.stringify({
  RayID: '99aad9fc9a580a44',
  EdgeStartTimestamp: '2026-12-13T13:15:03.250Z',
  ClientRequestHost: 'example.com',
  ClientRequestMethod: 'GET',
  ClientRequestPath: '/',
  EdgeResponseStatus: 200,
});

const postgresql = JSON.stringify({
  timestamp: '2026-12-13 13:15:03.250 UTC',
  session_id: '693eaaa7.87',
  line_num: 4,
  error_severity: 'ERROR',
  state_code: '23505',
  message: 'duplicate key',
});

describe('ASP.NET Core native JSON Console', () => {
  it('detects and parses actual AddJsonConsole output with and without timestamps', () => {
    expect(detectLogFormat(nativeFixture)).toMatchObject({
      format: ASPNET_CORE_JSON_FORMAT, matchedLines: 6, sampledLines: 6,
    });
    const parsed = parseLogText(nativeFixture, ASPNET_CORE_JSON_FORMAT);
    expect(parsed.issues).toEqual([]);
    expect(parsed.entries.map((entry) => entry.lineNumber)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(parsed.entries.map((entry) => entry.level)).toEqual([
      'Information', 'Warning', 'Error', 'Information', 'Warning', 'Error',
    ]);
    expect(parsed.entries.slice(0, 3).map((entry) => entry.timestamp)).toEqual([null, null, null]);
    expect(parsed.entries.slice(3).every((entry) => entry.timestamp?.endsWith('Z'))).toBe(true);
    expect(parsed.entries[0]).toMatchObject({
      message: 'Processing GET /api/demo',
      metadata: {
        eventId: 2001, category: 'LogLens.Demo.Checkout',
        originalFormat: 'Processing {Method} {Path}', scopeCount: 1,
      },
    });
    expect(parsed.entries[2].metadata.exception).toContain('System.InvalidOperationException: Simulated checkout failure');
    expect(parsed.entries[5].metadata.sourceTimestamp).toMatch(/\.\d{7}Z$/u);
  });

  it('keeps newlines inside exception and message within the same physical entry', () => {
    const raw = '\uFEFF '+ native({
      EventId: -1,
      LogLevel: 'Critical',
      Message: 'Error al guardar\nSegundo mensaje',
      Exception: 'System.InvalidOperationException: detalle\r\n   at App.Main()',
      State: { '{OriginalFormat}': '{Message}', tenant: 'demo' },
      Scopes: ['scope'],
    });
    expect(parseAspnetCoreJsonLine(raw, 13)).toMatchObject({
      raw, lineNumber: 13, timestamp: null, level: 'Critical', message: 'Error al guardar\nSegundo mensaje',
      metadata: {
        eventId: -1, exception: 'System.InvalidOperationException: detalle\r\n   at App.Main()',
        originalFormat: '{Message}', scopeCount: 1,
      },
    });
    expect(parseAspnetCoreJsonLine(raw, 13)?.metadata).not.toHaveProperty('tenant');
  });

  it('handles a null message accompanied by an exception, without inventing a message', () => {
    expect(parse({ LogLevel: 'Error', Message: null, Exception: 'System.Exception: demo' }))
      .toMatchObject({ message: '', metadata: { exception: 'System.Exception: demo' } });
    expect(parse({ Message: null })).toBeNull();
  });

  it.each(['Trace', 'Debug', 'Information', 'Warning', 'Error', 'Critical'])('preserves %s', (level) => {
    expect(parse({ LogLevel: level })?.level).toBe(level);
  });

  it.each([
    ['2026-12-13T13:15:03.2504321+01:30', '2026-12-13T11:45:03.250Z'],
    ['2026-12-13 13:15:03.1Z', '2026-12-13T13:15:03.100Z'],
    ['2026-12-13T13:15:03-07:00', '2026-12-13T20:15:03.000Z'],
    ['2026-12-13 13:15:03.1234567', '2026-12-13T13:15:03.1234567'],
    ['2026-12-13T13:15:03', '2026-12-13T13:15:03'],
    ['13:15:03 ', null],
    ['2026-02-30T13:15:03Z', null],
    ['2026-12-13T24:00:00Z', null],
    ['2026-12-13T13:15:03+14:30', null],
    ['2026-12-13T13:15:03+01:60', null],
    ['0001-01-01T00:00:00+01:00', null],
  ])('handles timestamp %s without guessing missing data', (source, timestamp) => {
    expect(parse({ Timestamp: source })).toMatchObject({ timestamp, metadata: { sourceTimestamp: source } });
  });

  it.each([
    { EventId: undefined }, { EventId: 2147483648 }, { EventId: 1.5 }, { EventId: '5' },
    { LogLevel: 'Info' }, { LogLevel: 'None' }, { Category: 42 }, { Message: true },
    { Message: undefined }, { Exception: {} }, { Timestamp: 123 }, { State: [] },
    { Scopes: 'invalid' },
  ])('rejects invalid structural fields: %j', (fields) => {
    expect(parse(fields)).toBeNull();
  });

  it('preserves line numbers and collects a malformed line separately', async () => {
    const input = '\uFEFF' + native() + '\r\n\r\n{"invalid":\r\n' + native({ EventId: 2 });
    expect(await detectFileFormat(new File([input], 'arbitrary.log'))).toMatchObject({
      format: ASPNET_CORE_JSON_FORMAT, matchedLines: 2, sampledLines: 3,
    });
    const parsed = parseLogText(input, ASPNET_CORE_JSON_FORMAT);
    expect(parsed.entries.map((item) => item.lineNumber)).toEqual([1, 4]);
    expect(parsed.issues.map((item) => item.lineNumber)).toEqual([3]);
  });

  it('uses the bounded sample without counting a cut-off record', async () => {
    const file = new File([native() + '\n' + native({ Message: 'f'.repeat(70_000) })], 'net.log');
    expect(await detectFileFormat(file)).toMatchObject({
      format: ASPNET_CORE_JSON_FORMAT, matchedLines: 1, sampledLines: 1,
    });
  });

  it('does not claim PostgreSQL or Cloudflare, and rejects mixed samples', () => {
    expect(detectLogFormat(postgresql).format).toBe('postgresql-jsonlog');
    expect(detectLogFormat(cloudflare).format).toBe('cloudflare-http');
    expect(detectLogFormat(native() + '\n' + postgresql).format).toBe('unknown');
    expect(detectLogFormat(native() + '\n' + cloudflare).format).toBe('unknown');
  });

  it('recognizes Docker JSON File without parsing it as this format', () => {
    const raw = '{"log":"app started\\n","stream":"stderr","time":"2026-12-13T13:15:03.250Z"}';
    expect(parseAspnetCoreJsonLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).toBe('docker-json-file');
  });

  it.each([
    '{"level":"error","message":"Generic JSON"}',
    '{"level":50,"pid":123,"time":1620000000000,"msg":"Pino log"}',
    '{"@t":"2026-12-13T13:15:03.250Z","@l":"Error","@mt":"Serilog CLEF"}',
    '{"Timestamp":"2026-12-13T13:15:03Z","Level":"Error","MessageTemplate":"Serilog JSON","Properties":{}}',
    'info: Microsoft.Hosting.Lifetime[14]',
    '[' + native() + ']',
    native().slice(0, -1),
    JSON.stringify(JSON.parse(native()), null, 2),
  ])('does not misclassify another envelope or non-NDJSON input: %s', (raw) => {
    expect(detectLogFormat(raw).format).toBe('unknown');
  });
});
