import { describe,expect,it } from 'vitest';
import { DockerComposeAggregator } from './dockerComposeSummary';
import { parseDockerComposeLine } from '../parsers/dockerCompose.parser';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';

const row=(name:string,time:string,message='ready')=>name+' | '+time+' '+message;

describe('Compose volume and recent context',()=>{
  it('keeps bounded bins exact across out-of-order UTC timestamps and opens matching lines',async()=>{
    const file=new Blob([[
      row('api-1','2026-12-27T09:00:00.999999999Z','ERROR text is not severity'),
      row('db-1','2026-12-27T09:00:01.000000001Z'),
      'bad',row('api-1','2026-12-27T10:00:00+01:00'),row('db-1','2026-12-27T10:00:00Z'),
    ].join('\n')]);
    const result=await processLogFile(file,{maxStoredEntries:0});
    const summary=result.dockerCompose!;
    expect(result.levelCounts).toEqual({UNKNOWN:4});
    expect(result.invalidLines).toBe(1);
    expect(summary.activity!.buckets.length).toBeLessThanOrEqual(64);
    expect(summary.activity!.buckets.reduce((n,b)=>n+b.lines,0)).toBe(4);
    expect(summary.recent.map(r=>r.line)).toEqual([5,4,2,1]);
    const adapter=getEditorAdapter('docker-compose');
    for(const b of summary.activity!.buckets.filter(b=>b.lines)){
      const matches=await scanMatches(file,{problem:null,text:'',filters:{dcWindow:b.time+':'+(b.time+summary.activity!.stepMs)}},adapter);
      expect(matches).toHaveLength(b.lines);
    }
    expect(await scanMatches(file,{problem:null,text:'',filters:{dcRecord:'valid'}},adapter)).toEqual([1,2,4,5]);
  });

  it('handles empty summaries and limits recent messages without inventing incidents',()=>{
    const aggregator=new DockerComposeAggregator();
    expect(aggregator.result()).toMatchObject({activity:null,recent:[],lines:0});
    for(let i=1;i<=15;i++)aggregator.add(parseDockerComposeLine(row('api-1','2026-12-27T09:00:00Z','x'.repeat(500)),i)!);
    const summary=aggregator.result();
    expect(summary.recent).toHaveLength(10);
    expect(summary.recent[0]).toMatchObject({line:15,message:'x'.repeat(240)});
    expect(summary.activity?.buckets).toEqual([{time:Date.parse('2026-12-27T09:00:00Z'),lines:15}]);
  });
});