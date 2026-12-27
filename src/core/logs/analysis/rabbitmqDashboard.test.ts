import { describe,expect,it } from 'vitest';
import { RabbitmqAggregator } from './rabbitmqJsonSummary';
import { rabbitmqFixture } from '../parsers/fixtures/rabbitmqJsonFixture';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';

describe('RabbitMQ diagnostics',()=>{
  it('uses explicit domains, modules, levels and exact window and process filters',async()=>{
    const file=new Blob([[
      rabbitmqFixture({level:'error',mfa:['rabbit_reader','run',1],msg:'closed',time:'2026-12-27T09:00:00.500Z'}),
      rabbitmqFixture({level:'warning',mfa:['rabbit_reader','run',1],time:'2026-12-27T09:00:01Z'}),
      'bad',
      rabbitmqFixture({level:'critical',domain:'rabbitmq.channel',pid:'<0.901.0>',mfa:['rabbit_channel','handle',2],time:'2026-12-27T09:00:02Z'}),
      rabbitmqFixture({domain:undefined,mfa:['rabbit','start',0],msg:'error text only',time:'2026-12-27T09:00:03Z'}),
    ].join('\n')]);
    const result=await processLogFile(file,{maxStoredEntries:0});
    const s=result.rabbitmqJson!;
    expect(result.invalidLines).toBe(1);
    expect(s).toMatchObject({events:4,errors:2,warnings:1,connectionErrors:1,channelErrors:1,missingDomains:1});
    expect(s.modules).toEqual(expect.arrayContaining([{name:'rabbit_reader',count:2,errors:1,firstLine:1}]));
    expect(s.latestErrors[0]).toMatchObject({line:4,pid:'<0.901.0>',domain:'rabbitmq.channel',module:'rabbit_channel'});
    const adapter=getEditorAdapter('rabbitmq-json');
    const match=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter);
    expect(await match({rabbitModule:'rabbit_reader',rabbitLevel:'@rabbit-errors'})).toEqual([1]);
    expect(await match({rabbitRecord:'missing-domain'})).toEqual([5]);
    expect(await match({rabbitRecord:'valid'})).toEqual([1,2,4,5]);
    const time=Date.parse('2026-12-27T09:00:00Z');
    expect(await match({rabbitRecord:'incident',rabbitWindow:time+':'+(time+2000)})).toEqual([1,2]);
  });
  it('handles empty state and bounds explicit module cardinality',async()=>{
    expect(new RabbitmqAggregator().result()).toMatchObject({events:0,errors:0,modules:[],latestErrors:[]});
    const rows=Array.from({length:502},(_,i)=>rabbitmqFixture({mfa:['rabbit_worker'+i,'run',0],level:'info'}));
    const s=(await processLogFile(new Blob([rows.join('\n')]),{maxStoredEntries:0})).rabbitmqJson!;
    expect(s).toMatchObject({events:502,errors:0,omittedModules:2,latestErrors:[]});
    expect(s.modules).toHaveLength(12);
  });
});