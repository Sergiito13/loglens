import { describe,expect,it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { processLogFile } from '../processing/processLogFile';
import { PhpErrorAggregator } from './phpErrorSummary';

const row=(level:string,message:string,time='[27-Dec-2026 10:11:12 UTC]')=>time+' PHP '+level+': '+message;

describe('PHP native dashboard diagnostics',()=>{
  const adapter=getEditorAdapter('php-error');
  it('keeps exact file/source line and repeated messages, logical traces and physical lines',async()=>{
    const error='Uncaught TypeError: Demo mismatch in /srv/demo/app.php:45';
    const file=new File([
      row('Fatal error',error),'\nStack trace:\n#0 {main}\n  thrown in /srv/demo/app.php on line 45\n',
      'malformed synthetic\n',
      row('Warning','Demo warning in /srv/demo/app.php on line 45'),'\n',
      row('Fatal error',error),'\n',
      row('Deprecated','Demo old call in /srv/demo/app.php on line 46','[27-Dec-2026 10:12:13 Europe/Madrid]'),'\n',
      row('Notice','Fatal error text only'),
    ],'php-error.log');
    const result=await processLogFile(file);
    const summary=result.phpError!;
    expect(result.parsedLines).toBe(8);expect(result.invalidLines).toBe(1);
    expect(summary).toMatchObject({events:5,errors:2,warnings:1,deprecated:1,eventsWithTrace:1,unresolvedTimezones:1,
      diagnostics:{missingLocation:1,locations:{rows:[{file:'/srv/demo/app.php',sourceLine:45,count:3,errors:2,warnings:1,firstLine:1},{file:'/srv/demo/app.php',sourceLine:46,count:1,errors:0,warnings:0}]},
        incidents:{rows:[{level:'Fatal error',message:error,count:2,firstLine:1},{level:'Warning',count:1},{level:'Deprecated',count:1}]}}});
    const lines=(filters:Record<string,string>)=>scanMatches(file,{text:'',problem:null,filters},adapter);
    expect(await lines({phpRecord:'valid'})).toEqual([1,6,7,8,9]);
    expect(await lines({phpRecord:'errors'})).toEqual([1,7]);
    expect(await lines({phpRecord:'trace'})).toEqual([1]);
    expect(await lines({phpRecord:'undated'})).toEqual([8]);
    expect(await lines({phpRecord:'missing-location'})).toEqual([9]);
    expect(await lines({phpLocation:JSON.stringify(['/srv/demo/app.php',45])})).toEqual([1,6,7]);
    expect(await lines({phpLocation:JSON.stringify(['/srv/demo/app.php',45]),phpRecord:'errors'})).toEqual([1,7]);
    expect(await lines({phpIncident:JSON.stringify(['Fatal error',error])})).toEqual([1,7]);
    expect(summary.latestErrors.map(item=>[item.line,item.endLine])).toEqual([[7,7],[1,4]]);
  });
  it('does not infer errors from text, handles empty/clean and bounds exact keys',()=>{
    const aggregation=new PhpErrorAggregator();
    expect(aggregation.result()).toMatchObject({events:0,errors:0,diagnostics:{locations:{rows:[]},incidents:{rows:[]}}});
    aggregation.add(adapter.parser.parseLine(row('Notice','Fatal error text only'),1)!,1);
    expect(aggregation.result()).toMatchObject({events:1,errors:0,diagnostics:{missingLocation:1,incidents:{rows:[]}}});
    for(let i=0;i<530;i++) aggregation.add(adapter.parser.parseLine(row('Warning','Synthetic '+i+' in /srv/demo/app.php on line '+i),i+2)!,1);
    const d=aggregation.result().diagnostics;
    expect(d.locations.rows).toHaveLength(8);
    expect(d.locations.omitted).toBe(522);
    expect(d.incidents.omitted).toBe(522);
  });
});
