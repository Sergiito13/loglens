import { describe, expect, it } from 'vitest';

import { detectFileFormat, detectLogFormat } from '../detection/detectLogFormat';
import { MYSQL_ERROR_FORMAT, parseMysqlErrorLine } from './mysqlError.parser';
import { parseLogText } from './parseLogText';

// Native stderr lines from a disposable MySQL Community Server 8.4.13.
const server = '2026-12-13T20:50:18.380591Z 0 [System] [MY-015017] [Server] MySQL Server Initialization - start.';
const innodb = '2026-12-13T20:50:18.390807Z 1 [System] [MY-013576] [InnoDB] InnoDB initialization has started.';
const note = "2026-12-13T20:50:18.388815Z 0 [Note] [MY-010747] [Server] Plugin 'FEDERATED' is disabled.";
const warning = '2026-12-13T20:50:18.390807Z 9 [Warning] [MY-010068] [Server] CA certificate is self signed.';
const error = '2026-12-13T20:50:18.390807Z 21 [Error] [MY-010119] [Server] Aborting';
const postgres = '{"timestamp":"2026-12-13 20:50:18.390 UTC","session_id":"675e.2","line_num":1,"error_severity":"ERROR","message":"connection refused"}';

describe('MySQL 8.x traditional error log', () => {
  it('keeps the original line and extracts native metadata', () => {
    expect(parseMysqlErrorLine(innodb, 42)).toEqual({
      format: MYSQL_ERROR_FORMAT,
      lineNumber: 42,
      timestamp: '2026-12-13T20:50:18.390Z',
      level: 'System',
      message: 'InnoDB initialization has started.',
      raw: innodb,
      metadata: {
        errorCode: 'MY-013576', subsystem: 'InnoDB', threadId: '1',
        sourceTimestamp: '2026-12-13T20:50:18.390807Z', logTimezone: 'Z',
      },
    });
  });

  it.each([[server, 'System'], [note, 'Note'], [warning, 'Warning'], [error, 'Error']])(
    'preserves severity for %s',
    (raw, level) => expect(parseMysqlErrorLine(raw, 1)?.level).toBe(level),
  );

  it('normalizes offset timestamps across days and preserves exact big thread IDs', () => {
    const raw = '2026-12-13T00:15:18.390807+05:30 18446744073709551615 [Warning] [MY-010068] [Server] TLS [local]';
    expect(parseMysqlErrorLine(raw, 2)).toMatchObject({
      timestamp: '2026-12-12T18:45:18.390Z', message: 'TLS [local]',
      metadata: { threadId: '18446744073709551615', logTimezone: '+05:30' },
    });
  });

  it.each([
    server.replace('2026-12-13', '2026-02-29'),
    server.replace('20:50', '24:00'),
    server.replace('18.380591Z', '18.380591+05:60'),
    server.replace('18.380591Z', '18.380591'),
    server.replace('MY-015017', 'MY-15017'),
    server.replace('MY-015017', 'XX-015017'),
    server.replace('[Server] ', ''),
    server.replace('[System]', '[INFO]'),
    server.replace('MySQL Server Initialization - start.', ''),
    '2017-01-19T13:12:34.126644Z 0 [Note] mysqld ready for connections',
    '2026-12-13 20:50:18 0 [ERROR] InnoDB: Unable to open the first data file',
    '# Query_time: 2.101 Lock_time: 0.000 Rows_sent: 1 Rows_examined: 3',
    '{"prio":3,"err_code":10051,"subsystem":"Server","label":"Note","msg":"Event scheduler"}',
    postgres,
  ])('does not parse %s', (raw) => {
    expect(parseMysqlErrorLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).not.toBe(MYSQL_ERROR_FORMAT);
  });

  it('detects native text in a Blob with BOM and CRLF, including one malformed line', async () => {
    const content = '\uFEFF' + [server, '', 'not a native log entry', innodb, warning, note].join('\r\n');
    await expect(detectFileFormat(new File([content], 'mysql.err'))).resolves.toMatchObject({
      format: MYSQL_ERROR_FORMAT, matchedLines: 4, sampledLines: 5,
    });
    const parsed = parseLogText(content, MYSQL_ERROR_FORMAT);
    expect(parsed.entries.map((entry) => entry.lineNumber)).toEqual([1, 4, 5, 6]);
    expect(parsed.issues).toMatchObject([{ lineNumber: 3 }]);
  });

  it('does not misidentify PostgreSQL or accept samples containing both formats', () => {
    expect(detectLogFormat(postgres).format).toBe('postgresql-jsonlog');
    expect(detectLogFormat([server, innodb, warning, postgres].join('\n')).format).toBe('unknown');
  });
});
