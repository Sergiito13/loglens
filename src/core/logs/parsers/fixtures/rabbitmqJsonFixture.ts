export const rabbitmqFixture = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  time: '2024-10-04 03:38:35.600956-04:00', level: 'info', msg: 'synthetic accepted connection',
  pid: '<0.899.0>', domain: 'rabbitmq.connection', ...overrides,
});

export const rabbitmqSample = [
  rabbitmqFixture(),
  rabbitmqFixture({ level: 'error', pid: '<0.900.0>', msg: 'Synthetic connection error' }),
  '',
  rabbitmqFixture({ level: 'warning', domain: 'rabbitmq.queue', msg: 'Synthetic warning' }),
  rabbitmqFixture({ level: 'critical', domain: 'rabbitmq.channel', msg: 'Synthetic channel error', time: '2024-10-04T07:40:00Z' }),
  'invalid row',
  rabbitmqFixture({ domain: undefined, file: 'rabbit.erl', mfa: ['rabbit', 'start_it', 1], line: 42, level: 'notice' }),
  rabbitmqFixture({ domain: 'otp.sasl', level: 'info', msg: 'error mentioned only in text' }),
].join('\n');
