import { describe,expect,it } from 'vitest';
import { processLogFile } from '../processing/processLogFile';
import { PfsenseFilterlogAggregator } from './pfsenseFilterlogSummary';
import { pfsenseFilterlogEditorAdapter } from '../../editor/adapters/pfsenseFilterlog.adapter';
import { scanMatches } from '../../editor/relatedIndex';
import { reportDetails } from '../report/reportData';
import { parsePfsenseFilterlogLine } from '../parsers/pfsenseFilterlog.parser';

const blocked='12,,,1700000012,em0,match,block,in,4,0x0,,49,776,0,DF,6,tcp,60,198.51.100.10,192.0.2.5,49200,443,0,S,1,,64240,,mss';
const allowed='5,0,,1700000005,igb1,match,pass,out,6,0x00,0x00000,64,udp,17,88,2001:db8::1,2001:db8:2::53,53000,53,40';
const r=(minute:string,packet:string)=>'<134>1 2026-12-29T11:'+minute+':00Z gw.example filterlog 99 - - '+packet;
describe('pfSense dashboard and exact drilldown',()=>{
  it('aggregates all lines independently of retained editor preview and does not infer failures',async()=>{
    const raw=[r('00',blocked),allowed,r('02',blocked.replace(',block,',',reject,')),'malformed',r('04',blocked),''].join('\n');
    const blob=new File([raw],'filter.log');
    const result=await processLogFile(blob,{maxStoredEntries:1,chunkSizeBytes:59});
    expect(result).toMatchObject({format:'pfsense-filterlog',parsedLines:4,invalidLines:1,truncatedEntries:true,
      pfsenseFilterlog:{records:4,actions:{pass:1,block:2,reject:1,unknown:0},v4:3,v6:1,undated:1,
        tracker:{rows:[{name:'1700000012',count:3,denied:3,firstLine:1},{name:'1700000005',count:1,denied:0,firstLine:2}]}},
      reportAnalysis:{errorCount:0}});
    const s=result.pfsenseFilterlog!;
    expect(s.latestDenied.map(e=>e.line)).toEqual([5,3,1]);
    expect(s.trend?.buckets.length).toBe(5);
    expect(s.trend?.buckets[1].counts).toEqual({pass:0,block:0,reject:0,unknown:0});
    expect(reportDetails(result)).toContainEqual({label:'Paquetes bloqueados',value:2});
    const cases:[Record<string,string>,number[]][]=[
      [{pfAction:'valid'},[1,2,3,5]],[{pfAction:'invalid'},[4]],[{pfAction:'invalid',pfInterface:'igb1'},[]],[{pfAction:'block'},[1,5]],[{pfAction:'reject'},[3]],[{pfAction:'pass'},[2]],
      [{pfVersion:'6'},[2]],[{pfTracker:'1700000012'},[1,3,5]],[{pfInterface:'igb1'},[2]],
      [{pfDirection:'in'},[1,3,5]],[{pfProtocol:'udp'},[2]],[{pfSource:'198.51.100.10'},[1,3,5]],
      [{pfDestination:'192.0.2.5'},[1,3,5]],[{pfPort:'53'},[2]],[{pfReason:'match',pfAction:'reject'},[3]],
      [{pfWindow:Date.parse('2026-12-29T11:02:00Z')+':'+Date.parse('2026-12-29T11:03:00Z')},[3]],
    ];
    for(const [filters,lines] of cases) expect(await scanMatches(blob,{problem:null,text:'',filters},pfsenseFilterlogEditorAdapter)).toEqual(lines);
  });
  it('supports empty and pass-only aggregates without fabricated blocks',()=>{
    const a=new PfsenseFilterlogAggregator();
    expect(a.result()).toMatchObject({records:0,trend:null,latestDenied:[]});
    a.add(parsePfsenseFilterlogLine(allowed,8)!);
    expect(a.result()).toMatchObject({records:1,actions:{pass:1,block:0,reject:0,unknown:0},undated:1,latestDenied:[]});
  });
  it('caps cardinality and preserves exact global counts',()=>{
    const a=new PfsenseFilterlogAggregator();
    for(let i=0;i<502;i++)a.add(parsePfsenseFilterlogLine(blocked.replace('1700000012',String(i+1)),i+1)!);
    expect(a.result()).toMatchObject({records:502,actions:{block:502},tracker:{omitted:2}});
    expect(a.result().tracker.rows).toHaveLength(8);
  });
});
