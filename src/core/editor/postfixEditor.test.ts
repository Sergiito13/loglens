import { expect,it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
const records=[
 'Jan  1 08:15:00 mx postfix/qmgr[123]: ABC123DEF: from=<user@example.test>, status=expired, returned to sender',
 'Jan  1 08:15:01 mx postfix/smtpd[124]: NOQUEUE: reject: RCPT from mx[192.0.2.1]: 550 5.1.1 user unknown',
 'Jan  1 08:15:02 mx postfix/qmgr[123]: ABC123DEF: removed',
 'malformed no process'
];
it('filters exact Postfix categories, queue IDs and invalid lines; navigates to physical source',async()=>{
 const file=new Blob([records.join('\r\n')]);
 const adapter=getEditorAdapter('postfix-mail');
 const query=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter,undefined,5);
 expect(await query({postfixCategory:'expired'})).toEqual([1]);
 expect(await query({postfixQueue:'ABC123DEF'})).toEqual([1,3]);
 expect(await query({postfixQueue:'abc123def'})).toEqual([]);
 expect(await query({postfixProcess:'smtpd'})).toEqual([2]);
 expect(await query({postfixHost:'mx'})).toEqual([1,2,3]);
 expect(await query({postfixCategory:'invalid'})).toEqual([4]);
 const inspection=adapter.inspect(adapter.parser.parseLine(records[0],1)!);
 expect(inspection.fields).toContainEqual(expect.objectContaining({id:'queueId',value:'ABC123DEF'}));
 expect(inspection.actions).toContainEqual(expect.objectContaining({filters:{postfixQueue:'ABC123DEF'}}));
});
