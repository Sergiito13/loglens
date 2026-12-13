import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';
import { parseLogText } from '../parsers/parseLogText';
import { parseSpringBootLine, SPRING_BOOT_FORMAT } from '../parsers/springBoot.parser';

const header = '2026-12-13T14:48:34.235+01:00 ERROR 1245 --- [orders] [http-nio-8080-exec-1] c.e.orders.OrderController : Request failed: create order';
const legacy = '2026-12-13 13:48:35.236  INFO 1245 --- [           main] c.e.orders.Application : Started';
const trace = [
  'java.lang.IllegalStateException: Request failed',
  '\tat app//com.example.orders.OrderService.submit(OrderService.java:42) ~[orders.jar:1.0]',
  '\tSuppressed: java.io.IOException: Could not close',
  '\t\tat com.example.orders.Client.close(Unknown Source)',
  'Caused by: java.net.ConnectException: Connection refused',
  '\tat java.base/sun.nio.ch.Net.connect(Native Method) ~[na:na]',
  '\t... 14 common frames omitted',
];

describe('Spring Boot / Logback text', () => {
  it('detects an arbitrarily named log with BOM and CRLF', async () => {
    const file = new File(['\uFEFF', [header, ...trace, legacy].join('\r\n')], 'archived.txt');
    expect(await detectFileFormat(file)).toEqual({
      format: SPRING_BOOT_FORMAT,
      name: 'Spring Boot / Logback',
      confidence: 1,
      matchedLines: 9,
      sampledLines: 9,
    });
  });

  it('groups a chained Java exception as one event and preserves physical lines', () => {
    const result = parseLogText([header, '', ...trace, legacy].join('\r\n'), SPRING_BOOT_FORMAT);
    expect(result.issues).toEqual([]);
    expect(result.totalNonEmptyLines).toBe(9);
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0]).toEqual({
      format: SPRING_BOOT_FORMAT,
      lineNumber: 1,
      timestamp: '2026-12-13T13:48:34.235Z',
      level: 'ERROR',
      raw: header,
      message: 'Request failed: create order',
      metadata: {
        applicationContext: 'orders',
        thread: 'http-nio-8080-exec-1',
        logger: 'c.e.orders.OrderController',
        pid: '1245',
        exceptionClass: 'java.lang.IllegalStateException',
        trace: trace.join('\n'),
        endLineNumber: 9,
      },
    });
    expect(result.entries[1]).toMatchObject({
      lineNumber: 10, timestamp: '2026-12-13T13:48:35.236', level: 'INFO',
      metadata: { thread: 'main', endLineNumber: 10 },
    });
    expect(result.entries[1].metadata).not.toHaveProperty('applicationContext');
  });

  it('accepts Jansi colors, optional application group and an omitted PID', () => {
    const colored = '2026-12-13T14:48:34.235Z \u001b[33m WARN\u001b[0m --- [orders] [sales] [main] ROOT : Awaiting input';
    const result = parseSpringBootLine(colored, 7);
    expect(result).toMatchObject({
      lineNumber: 7, level: 'WARN', raw: colored, message: 'Awaiting input',
      metadata: { thread: 'main', logger: 'ROOT', application: 'orders', applicationGroup: 'sales' },
    });
    expect(result?.metadata).not.toHaveProperty('pid');
  });

  it('distinguishes default Micrometer correlation IDs from thread and application context', () => {
    const correlationId = '00699cf3683b1a4579c3fdef7a555555-ba73113a13e24267';
    const raw = header.replace(' c.e.orders.', ' [' + correlationId + '] c.e.orders.');
    expect(detectLogFormat(raw).format).toBe(SPRING_BOOT_FORMAT);
    expect(parseSpringBootLine(raw, 1)?.metadata).toMatchObject({
      thread: 'http-nio-8080-exec-1', applicationContext: 'orders', correlationId,
    });
  });

  it('does not attach frames across malformed lines or attach orphan traces', () => {
    const result = parseLogText([trace[1], header, 'not a trace', trace[5], legacy].join('\n'), SPRING_BOOT_FORMAT);
    expect(result.entries.map(({ lineNumber }) => lineNumber)).toEqual([2, 5]);
    expect(result.issues.map(({ lineNumber }) => lineNumber)).toEqual([1, 3, 4]);
    expect(result.entries[0].metadata).not.toHaveProperty('trace');
  });

  it('detects long traces when the file sample cuts off a frame', async () => {
    const frame = '\tat com.example.' + 'package.'.repeat(22) + 'Service.run(Service.java:55)';
    const blob = new Blob([[header, trace[0], ...Array<string>(400).fill(frame)].join('\n')]);
    expect(blob.size).toBeGreaterThan(64 * 1024);
    expect(await detectFileFormat(blob)).toMatchObject({
      format: SPRING_BOOT_FORMAT, matchedLines: 50, sampledLines: 50,
    });
  });

  it.each([
    '{"level":"ERROR","message":"Failed"}',
    trace.join('\n'),
    '2026-12-13 13:48:35.236 INFO [main] com.example.App - Started',
    header.replace('2026-12-13', '2026-02-29'),
    header.replace('+01:00', '+24:00'),
    header.replace('1245 ---', '1245---'),
    [header, 'unrelated message', 'broken record'].join('\n'),
  ])('does not guess Spring Boot from unsupported text', (content) => {
    expect(detectLogFormat(content).format).toBe('unknown');
  });

  const access = '192.0.2.12 - - [13/Dec/2026:14:48:34 +0000] "GET / HTTP/1.1" 200 512';

  it.each([
    ['2026/12/13 14:48:34 [error] 1#1: *1 upstream timed out', 'nginx-error'],
    [access, 'http-access'],
    [access + ' "-" "Mozilla/5.0"', 'http-access'],
    ['[2026-12-13 14:48:34] production.ERROR: Connection refused', 'laravel'],
    ['orders-1 | 2026-12-13T14:48:34.235345123Z ' + header, 'docker-compose'],
    ['{"RayID":"8deadc0de0000001","ClientRequestHost":"shop.example","ClientRequestMethod":"GET","EdgeResponseStatus":200,"EdgeStartTimestamp":"2026-12-13T14:48:34Z","ClientRequestPath":"/"}', 'cloudflare-http'],
  ])('keeps %s in its established format and rejects mixed samples', (raw, format) => {
    expect(detectLogFormat(raw).format).toBe(format);
    expect(detectLogFormat([header, raw, header].join('\n')).format).toBe('unknown');
  });
});
