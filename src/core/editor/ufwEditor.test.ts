import { describe,expect,it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
const packet='IN=wlan0 OUT= SRC=192.0.2.10 DST=198.51.100.1 LEN=60 PROTO=TCP SPT=2345 DPT=443 SYN';
const records=['[UFW BLOCK] '+packet,'[UFW AUDIT] '+packet,'[UFW ALLOW] '+packet.replace('DPT=443','DPT=80'),'[UFW BLOCK] malformed'];
describe('UFW editor',()=>{
  it('finds exact decisions, ports and physical invalid lines; inspects original fields',async()=>{
    const file=new Blob([records.join('\r\n')]);
    const adapter=getEditorAdapter('ufw');
    const query=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter,undefined,7);
    expect(await query({ufwAction:'block'})).toEqual([1]);
    expect(await query({ufwPort:'443'})).toEqual([1,2]);
    expect(await query({ufwAction:'invalid'})).toEqual([4]);
    expect(await query({ufwIn:'wlan0'})).toEqual([1,2,3]);
    const inspection=adapter.inspect(adapter.parser.parseLine(records[1],2)!);
    expect(inspection.badge?.label).toContain('Auditoría');
    expect(inspection.fields).toContainEqual(expect.objectContaining({id:'destinationPort',value:443}));
  });
});
