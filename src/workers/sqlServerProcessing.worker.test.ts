import { describe, expect, it } from 'vitest';
import { sqlServerSample, utf16Fixture } from '../core/logs/parsers/fixtures/sqlServerFixture';
import { parseSqlServerErrorLine } from '../core/logs/parsers/sqlServerError.parser';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import { sqlServerTextFile } from '../core/logs/processing/sqlServerEncoding';
import { createSqlServerErrorPeakRange } from '../core/logs/processing/tableTimeRange';

describe('SQL Server ERRORLOG', () => {
  it('distinguishes native records from unrelated timestamps and preserves milliseconds without inferring timezone or severity', () => {
    expect(detectLogFormat(sqlServerSample).format).toBe('sql-server-error');
    expect(detectLogFormat('2026-12-24 09:00:01.123 Server Generic unrecognized text').format).toBe('unknown');
    expect(parseSqlServerErrorLine(sqlServerSample.split('\n')[1],2)).toMatchObject({ timestamp: '2026-12-24T09:00:01.123', level: 'UNKNOWN', metadata: { spid: '12', severity: null } });
    expect(parseSqlServerErrorLine(sqlServerSample.split('\n')[2],3)).toMatchObject({ level: 'ERROR', metadata: { errorNumber: 50001, severity: 16, state: 1 } });
    expect(parseSqlServerErrorLine(sqlServerSample.split('\n')[5],6)).toBeNull();
  });
  it.each(['ERRORLOG','ERRORLOG.1'])('imports %s including UTF-16 BOM, counts only explicit diagnostic severity and preserves physical lines', async name => {
    expect(acceptsLogFilename(name)).toBe(true);
    const file = new File([utf16Fixture(sqlServerSample.replaceAll('\n','\r\n'))], name);
    const result = await processLogFile(file, { chunkSizeBytes: 11 });
    expect(result).toMatchObject({ format: 'sql-server-error', parsedLines: 5, invalidLines: 1, sqlServer: { events: 5, errors: 1, informational: 1, unknown: 3, latestErrors: [{line: 3}] }, temporal: { totalDated: 5 } });
    const text = await sqlServerTextFile(file);
    const adapter = getEditorAdapter(result.format);
    const query = { problem: null, text: '', filters: {} };
    expect(await scanMatches(text, {...query, filters: { severity:'16' }}, adapter)).toEqual([3]);
    expect(await scanMatches(text, {...query, filters: { process:'Logon' }}, adapter)).toEqual([3,4]);
    expect(await scanMatches(text, {...query, text:'diagnostic detail'}, adapter)).toEqual([4]);
    const time = Date.parse('2026-12-24T09:00:02Z');
    expect(await scanMatches(text, {...query, peakRange:createSqlServerErrorPeakRange(time,time)}, adapter)).toEqual([3]);
  });
  it('bounds preview and group cardinality on 50,000 synthetic rows', async () => {
    const count = 50_000;
    const rows = Array.from({length:count}, (_,i) => '2026-12-24 09:00:00.03 spid' + (i+1) + ' Synthetic message');
    const file = new File([rows.join('\n')],'ERRORLOG');
    const result = await processLogFile(file);
    expect(result).toMatchObject({ parsedLines:count, invalidLines:0, truncatedEntries:true, sqlServer: {events:count,errors:0,unknown:count,omittedProcesses:count-500} });
    expect(result.entries).toHaveLength(25);
    expect(await scanMatches(file,{problem:null,text:'',filters:{process:'spid50000'}},getEditorAdapter(result.format))).toEqual([count]);
  },20_000);
});
