import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';
import { DOCKER_COMPOSE_FORMAT, parseDockerComposeLine } from '../parsers/dockerCompose.parser';
import { parseLogText } from '../parsers/parseLogText';
import { processLogFile } from '../processing/processLogFile';

const web = 'web-1  | 2026-12-12T18:31:02.123456789Z starting Joomla';
const db = 'db-2   | 2026-12-12T18:31:03.200000000Z MariaDB ready | port 3306';
const laravel = '[2026-12-12 18:31:04] production.ERROR: Connection refused';
const nginx = '2026/12/12 18:31:04 [error] 1#1: *1 upstream timed out';
const access = '192.0.2.18 - - [12/Dec/2026:18:31:04 +0000] "GET / HTTP/1.1" 200 512';

describe('Docker Compose logs', () => {
  it('detects an export independently of the filename and supports BOM and CRLF', async () => {
    const file = new File(['\uFEFF' + web + '\r\n\r\n' + db], 'laravel.log');
    const detection = await detectFileFormat(file);
    expect(detection).toEqual({
      format: DOCKER_COMPOSE_FORMAT, name: 'Docker Compose', confidence: 1,
      matchedLines: 2, sampledLines: 2,
    });
    const parsed = parseLogText(await file.text(), detection.format);
    expect(parsed.entries[0]).toEqual({
      format: DOCKER_COMPOSE_FORMAT, lineNumber: 1,
      timestamp: '2026-12-12T18:31:02.123456789Z', level: 'UNKNOWN',
      message: 'starting Joomla', raw: web, metadata: { container: 'web-1' },
    });
    expect(parsed.entries[1]).toMatchObject({
      lineNumber: 3, message: 'MariaDB ready | port 3306',
      metadata: { container: 'db-2' },
    });
    expect(parsed.issues).toEqual([]);
  });

  it('preserves custom names, original content and indentation without guessing severity or service', () => {
    const raw = 'custom.db_7 | 2026-12-12T00:15:00.01+01:00   ERROR: ñ  ';
    expect(parseDockerComposeLine(raw, 12)).toMatchObject({
      raw, lineNumber: 12, timestamp: '2026-12-11T23:15:00.01Z',
      message: '  ERROR: ñ  ', level: 'UNKNOWN', metadata: { container: 'custom.db_7' },
    });
    expect(parseDockerComposeLine(raw, 12)?.metadata).not.toHaveProperty('service');
  });

  it('allows an empty container message', () => {
    const raw = 'web-1 | 2026-12-12T18:31:02Z ';
    expect(detectLogFormat(raw).format).toBe(DOCKER_COMPOSE_FORMAT);
    expect(parseDockerComposeLine(raw, 1)).toMatchObject({ raw, message: '' });
  });

  it.each([
    '2026-12-12T18:31:02.123456789Z no prefix',
    'web-1 | no timestamp',
    'web-1 | 2026-02-29T18:31:02Z invalid calendar date',
    'web-1 | 2026-12-12T24:00:00Z invalid time',
    'web-1 | 2026-12-12T18:31:02+24:00 invalid offset',
    'web-1 | 2026-12-12T18:31:02.1234567890Z invalid precision',
    'web-1 | 2026-12-12T18:31:02 missing timezone',
    'web-1 | 2026-12-12T18:31:02Zmissing separator',
    '\u001b[33mweb-1\u001b[0m | 2026-12-12T18:31:02Z use no-color',
    'web-1 exited with code 0',
  ])('does not parse or detect unsupported lines: %s', (raw) => {
    expect(parseDockerComposeLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).toBe('unknown');
  });

  it('recognizes Docker JSON File without parsing it as this format', () => {
    const raw = '{"log":"message","stream":"stderr","time":"2026-12-12T18:31:02Z"}';
    expect(parseDockerComposeLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).toBe('docker-json-file');
  });

  it.each([[nginx, 'nginx-error'], [access, 'http-access'], [laravel, 'laravel']])(
    'keeps native format detection and distinguishes container payloads from mixed files',
    (raw, format) => {
      expect(detectLogFormat(raw).format).toBe(format);
      expect(detectLogFormat('web-1 | 2026-12-12T18:31:02Z ' + raw).format).toBe(DOCKER_COMPOSE_FORMAT);
      expect(detectLogFormat([web, db, raw].join('\n')).format).toBe('unknown');
    },
  );

  it('reports a malformed line after detection and keeps adjacent physical line numbers', () => {
    const malformed = 'web-1 | timestamp missing';
    const raw = [web, malformed, db].join('\n');
    expect(detectLogFormat(raw).format).toBe(DOCKER_COMPOSE_FORMAT);
    expect(parseLogText(raw, DOCKER_COMPOSE_FORMAT)).toMatchObject({
      totalNonEmptyLines: 3, entries: [{ lineNumber: 1 }, { lineNumber: 3 }],
      issues: [{ lineNumber: 2, raw: malformed }],
    });
  });

  it('uses the existing file entry point across chunk boundaries', async () => {
    const file = new File([web + '\n' + db], 'compose.log');
    expect(await processLogFile(file, { chunkSizeBytes: 11 })).toMatchObject({
      format: DOCKER_COMPOSE_FORMAT, parsedLines: 2, invalidLines: 0,
      levelCounts: { UNKNOWN: 2 },
      entries: [{ raw: web }, { raw: db }],
    });
  });
});
