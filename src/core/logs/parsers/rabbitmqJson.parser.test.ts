import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { hasRabbitmqEvidence, parseRabbitmqJsonLine } from './rabbitmqJson.parser';

export const rabbitmqFixture = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  time: '2024-10-04 03:38:35.600956-04:00', level: 'info', msg: 'synthetic accepted connection',
  pid: '<0.899.0>', domain: 'rabbitmq.connection', ...overrides,
});

describe('RabbitMQ default JSON parser', () => {
  it('preserves physical line, source timestamp and decoded message', () => {
    const raw = rabbitmqFixture({ msg: 'connection\ncontinued' });
    const parsed = parseRabbitmqJsonLine(raw, 42);
    expect(parsed).toMatchObject({ lineNumber: 42, timestamp: '2024-10-04T07:38:35.600Z', level: 'INFO', raw,
      message: 'connection\ncontinued', metadata: { pid: '<0.899.0>', domain: 'rabbitmq.connection', sourceTimestamp: '2024-10-04 03:38:35.600956-04:00' } });
  });
  it('recognizes broker module and source file evidence and other Erlang entries only in detected broker context', () => {
    const mfa = rabbitmqFixture({ domain: undefined, file: 'rabbit.erl', mfa: ['rabbit', 'start_it', 1], line: 427, level: 'notice' });
    const generic = rabbitmqFixture({ domain: 'otp.sasl', level: 'critical' });
    expect(hasRabbitmqEvidence(parseRabbitmqJsonLine(mfa, 1)!)).toBe(true);
    expect(detectLogFormat(generic).format).toBe('unknown');
    expect(detectLogFormat(generic + '\n' + mfa).format).toBe('rabbitmq-json');
    expect(parseRabbitmqJsonLine(mfa, 1)?.metadata).toMatchObject({ mfa: 'rabbit:start_it/1', sourceLine: 427, sourceFile: 'rabbit.erl' });
  });
  it.each([{ time: '2024-02-30 03:00:00Z' }, { time: '2024-10-04 03:00:00' }, { time: 1728000000000 }, { level: 'warningg' },
    { pid: '899' }, { msg: {} }, { time: '2024-10-04 03:00:00+24:00' }])('rejects invalid native fields: %j', override => {
    expect(parseRabbitmqJsonLine(rabbitmqFixture(override), 1)).toBeNull();
  });
  it('does not classify generic JSON or source-looking message text', () => {
    expect(detectLogFormat(JSON.stringify({ time: '2024-10-04T03:00:00Z', level: 'info', msg: 'rabbitmq.connection' })).format).toBe('unknown');
    expect(detectLogFormat(rabbitmqFixture({ domain: 'rabbitmq_fake' })).format).toBe('unknown');
  });
});
