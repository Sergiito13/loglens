import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { processLogFile } from '../processing/processLogFile';
import { SpringBootDiagnostics } from './springBootDiagnostics';

const row = (time: string, level: string, thread: string, message = 'Synthetic diagnostic') =>
  time + ' ' + level + ' 42 --- [orders] [' + thread + '] com.example.Orders : ' + message;

describe('Spring Boot native incident drilldowns', () => {
  it('distinguishes clock bases, exact threads, logical events and physical header lines', async () => {
    const file = new File([
      row('2026-12-27T13:00:00.125Z', 'ERROR', 'worker-1'), '\n',
      'java.lang.IllegalStateException: Synthetic\n',
      '\tat com.example.Orders.run(Orders.java:42)\n',
      'malformed synthetic\n',
      row('2026-12-27T13:00:00.250', 'WARN', 'worker-1'), '\n',
      row('2026-12-27T13:00:00.500Z', 'INFO', 'worker-1', 'ERROR word is not severity'), '\n',
      row('2026-12-27T13:00:00.750Z', 'ERROR', 'worker-12'),
    ], 'spring-orders.log');
    const result = await processLogFile(file);
    expect(result.springBoot).toMatchObject({ events: 4, eventsWithTrace: 1, eventsWithExceptionClass: 1 });
    expect(result.invalidLines).toBe(1);
    expect(result.springBoot?.dashboard.spring?.threads[0]).toEqual({ name: 'worker-1', errors: 1, warnings: 1, firstLine: 1 });
    expect(result.springBoot?.dashboard.spring?.latest.map(item => [item.line,item.endLine])).toEqual([[7,7],[5,5],[1,3]]);
    const adapter = getEditorAdapter('spring-boot');
    const matches = (filters: Record<string,string>) => scanMatches(file, { text: '', problem: null, filters }, adapter);
    expect(await matches({ springRecord: 'valid' })).toEqual([1,5,6,7]);
    expect(await matches({ springRecord: 'trace' })).toEqual([1]);
    expect(await matches({ springRecord: 'incident', springThread: 'worker-1' })).toEqual([1,5]);
    const start = Date.parse('2026-12-27T13:00:00Z');
    expect(await matches({ springRecord: 'incident', springWindow: 'utc:' + start + ':' + (start + 1000) })).toEqual([1,7]);
    expect(await matches({ springRecord: 'incident', springWindow: 'wall:' + start + ':' + (start + 1000) })).toEqual([5]);
  });
  it('keeps bounded, exact thread rankings and never treats INFO as error', () => {
    const diagnostic = new SpringBootDiagnostics();
    const parser = getEditorAdapter('spring-boot').parser;
    expect(diagnostic.result()).toEqual({ threads: [], omittedThreads: 0, latest: [] });
    diagnostic.add(parser.parseLine(row('2026-12-27T13:00:00.000Z','INFO','clean','ERROR word'), 1)!);
    expect(diagnostic.result().threads).toEqual([]);
    for(let i=0;i<550;i++) diagnostic.add(parser.parseLine(row('2026-12-27T13:00:01.000Z','ERROR','worker-'+i), i+2)!);
    expect(diagnostic.result()).toMatchObject({ omittedThreads: 540 });
    expect(diagnostic.result().threads).toHaveLength(10);
    expect(diagnostic.result().latest).toHaveLength(8);
  });
});
