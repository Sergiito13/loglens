import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { dockerJsonSample } from '../../../../core/logs/parsers/fixtures/dockerJsonFixture';
it('renders stdout and stderr separately, with UTC and latest original line',async()=>{
  const file=new File([dockerJsonSample],'container-json.log');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for (const label of ['Docker JSON File','stdout','stderr','Multilínea','UTC','Últimos registros','Línea 2']) expect(html).toContain(label);
  expect(html).not.toContain('Últimos errores');
});

it('preserves sparse UTC gaps, exact counts and half-open window filtering', async () => {
  const { dockerChartSeries, dockerWindowKey, DockerJsonAggregator } = await import('../../../../core/logs/analysis/dockerJsonSummary');
  const { getEditorAdapter } = await import('../../../../core/editor/adapters/registry');
  const { scanMatches } = await import('../../../../core/editor/relatedIndex');
  const base = Date.parse('2026-12-27T09:00:00Z');
  const output = (offset: number, stream: string, log: string) => JSON.stringify({ log, stream, time: new Date(base + offset).toISOString() });
  const file = new File([
    output(0,'stdout','hello\n'), '\n',
    output(999,'stderr','diagnostic\ncontext\n'), '\n',
    output(1000,'stderr','next bucket'), '\n',
    output(600000,'stdout','later\n'), '\n',
    'not-json\n',
  ], 'container.ndjson');
  const result = await processLogFile(file);
  const summary = result.dockerJson!;
  expect(summary).toMatchObject({ records: 4, stdout: 2, stderr: 2, multiline: 1, unterminated: 1,
    shapes: { stdout: { multiline: 0, unterminated: 0 }, stderr: { multiline: 1, unterminated: 1 } },
    recentStderr: [{ line: 3 }, { line: 2 }],
  });
  expect(result.invalidLines).toBe(1);
  const chart = dockerChartSeries(summary.temporal.all);
  expect(chart.buckets.length).toBeLessThanOrEqual(64);
  expect(chart.buckets.some(bucket => bucket.stdout === 0 && bucket.stderr === 0)).toBe(true);
  expect(chart.buckets.reduce((sum,bucket)=>sum+bucket.stdout+bucket.stderr,0)).toBe(4);
  const adapter = getEditorAdapter('docker-json-file');
  const match = (filters: Record<string,string>) => scanMatches(file, {problem:null,text:'',filters},adapter);
  expect(await match({ stream:'stderr', dockerWindow:dockerWindowKey(base,base+1000) })).toEqual([2]);
  expect(await match({ stream:'stderr', dockerWindow:dockerWindowKey(base+1000,base+2000) })).toEqual([3]);
  expect(await match({ stream:'stderr', shape:'multiline' })).toEqual([2]);
  expect(await match({ stream:'valid' })).toEqual([1,2,3,4]);
  const empty = new DockerJsonAggregator().result();
  expect(empty).toMatchObject({ records:0, stderr:0, recentStderr:[], shapes:{ stdout:{multiline:0,unterminated:0},stderr:{multiline:0,unterminated:0} } });
  expect(dockerChartSeries(empty.temporal.all).buckets).toEqual([]);
});

it('does not imply errors from diagnostic stderr or invent missing container metadata', async () => {
  const file = new File([JSON.stringify({log:'Diagnostic note\n',stream:'stderr',time:'2026-12-27T09:00:00Z'})], 'container.jsonl');
  const result = await processLogFile(file);
  expect(result.dockerJson).toMatchObject({ stderr:1, stdout:0, multiline:0, unterminated:0 });
  expect(result.levelCounts).toEqual({stderr:1});
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  expect(html).toContain('stderr indica origen, no severidad');
  expect(html).toContain('Últimos mensajes de stderr');
  expect(html).not.toContain('Últimos errores');
});