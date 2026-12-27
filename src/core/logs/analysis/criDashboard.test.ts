import { describe,expect,it } from 'vitest';
import { CriAggregator } from './criSummary';
import { criSample } from '../parsers/fixtures/criFixture';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';

describe('CRI dashboard logical drilldowns',()=>{
  it('matches grouped anchors exactly, including interleaved streams, gaps, EOF and timestamps',async()=>{
    const file=new Blob([criSample]);
    const result=await processLogFile(file,{maxStoredEntries:0,chunkSizeBytes:7});
    const s=result.cri!;
    expect(s.integrity).toEqual({stdout:{complete:1,assembled:1,incomplete:1},stderr:{complete:2,assembled:0,incomplete:1}});
    const adapter=getEditorAdapter('kubernetes-cri');
    const match=(filters:Record<string,string>,text='')=>scanMatches(file,{problem:null,text,filters},adapter,undefined,7);
    expect(await match({criRecord:'valid'})).toEqual([1,2,3,4,6,7]);
    expect(await match({criGroup:'complete'})).toEqual([1,2,6]);
    expect(await match({criGroup:'assembled'})).toEqual([1]);
    expect(await match({criGroup:'incomplete'})).toEqual([4,7]);
    expect(await match({criGroup:'complete',stream:'stderr'})).toEqual([2,6]);
    expect(await match({criGroup:'assembled',tag:'F'},'second')).toEqual([1]);
    const b=s.temporal.all.buckets[0];
    expect(await match({criGroup:'complete',criWindow:b.time+':'+(b.time+s.temporal.all.stepMs)})).toHaveLength(b.stdout+b.stderr);
  });
  it('keeps empty data and clean complete-only messages distinct and flushes on a blank separator',async()=>{
    const summary=new CriAggregator().result();
    expect(summary).toMatchObject({physical:0,complete:0,incomplete:0,assembled:0,recent:[]});
    const file=new Blob(['2026-12-24T09:00:00Z stdout P old\n\n2026-12-24T09:00:01Z stdout F new']);
    const result=await processLogFile(file);
    expect(result.cri).toMatchObject({physical:2,complete:1,incomplete:1,assembled:0});
    const adapter=getEditorAdapter('kubernetes-cri');
    expect(await scanMatches(file,{problem:null,text:'',filters:{criGroup:'incomplete'}},adapter)).toEqual([1]);
  });
});