import { describe,expect,it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { processLogFile } from '../processing/processLogFile';
import { PhpFpmSlowDiagnostics } from './phpFpmSlowDiagnostics';

const header=(time:string,pool:string,pid:number,script:string)=>'['+time+'] [pool '+pool+'] pid '+pid+'\nscript_filename = '+script+'\n';
const frame=(fn:string,file:string,line:number)=>'[0x00007f0000001234] '+fn+'() '+file+':'+line+'\n';

describe('PHP-FPM exact diagnostics',()=>{
 const adapter=getEditorAdapter('php-fpm-slow');
 it('separates first-frame identity, script/pool and wall time, counting partial and empty dumps accurately',async()=>{
   const base='27-Dec-2026 10:11:12';
   const file=new File([
     header(base,'demo',101,'/demo/index.php'),frame('query','/demo/db.php',42),frame('run','/demo/index.php',10),
     header(base,'demo',102,'/demo/index.php'),frame('query','/demo/db.php',42),'+++ dump failed\n',
     'malformed synthetic\n',
     header('27-Dec-2026 11:00:00','other',103,'/demo/other.php'),frame('query','/demo/db.php',42),
     header('27-Dec-2026 11:15:00','other',104,'/demo/other.php'),'+++ dump failed\n',
   ],'demo.slowlog');
   const result=await processLogFile(file);
   expect(result.phpFpmSlow).toMatchObject({events:4,frames:4,dumpFailures:2});
   expect(result.invalidLines).toBe(1);
   const d=result.phpFpmSlowDashboard!.diagnostics;
   expect(d).toMatchObject({withFrames:3,withoutFrames:1,partialFailures:1,
     frames:{rows:[{fn:'query',file:'/demo/db.php',sourceLine:42,count:3,firstLine:1}]},
     signatures:{rows:[{script:'/demo/index.php',count:2},{script:'/demo/other.php',count:1}]},
     poolScripts:{rows:[{pool:'demo',script:'/demo/index.php',count:2},{pool:'other',script:'/demo/other.php',count:2}]}});
   const lines=(filters:Record<string,string>)=>scanMatches(file,{text:'',problem:null,filters},adapter);
   expect(await lines({fpmRecord:'valid'})).toEqual([1,5,10,13]);
   expect(await lines({fpmRecord:'frames'})).toEqual([1,5,10]);
   expect(await lines({fpmRecord:'no-frames'})).toEqual([13]);
   expect(await lines({fpmRecord:'partial-failure'})).toEqual([5]);
   expect(await lines({fpmDump:'failed'})).toEqual([5,13]);
   expect(await lines({fpmPool:'demo',fpmScript:'/demo/index.php'})).toEqual([1,5]);
   expect(await lines({fpmFrame:JSON.stringify(['query','/demo/db.php',42])})).toEqual([1,5,10]);
   expect(await lines({fpmSignature:JSON.stringify(['/demo/index.php','query','/demo/db.php',42])})).toEqual([1,5]);
   const start=Date.UTC(2026,11,27,10);
   expect(await lines({fpmWindow:start+':'+(start+3600000)})).toEqual([1,5]);
   expect(result.phpFpmSlowDashboard?.recent[0]).toMatchObject({line:13,endLine:15,frames:0,failed:true});
 });
 it('handles empty state and bounds exact group keys without merging long names',()=>{
   const d=new PhpFpmSlowDiagnostics();
   expect(d.result()).toMatchObject({withFrames:0,withoutFrames:0,frames:{rows:[]},signatures:{rows:[]}});
   for(let i=0;i<530;i++)d.add({format:'php-fpm-slow',lineNumber:i+1,level:'slow',timestamp:null,message:'',raw:'',
     metadata:{pool:'demo',script:'/demo/script-'+i+'.php',topFunction:'query',topFile:'/demo/db.php',topLine:i,frames:1}});
   expect(d.result()).toMatchObject({withFrames:530,withoutFrames:0,frames:{omitted:522},signatures:{omitted:522},poolScripts:{omitted:522}});
   expect(d.result().frames.rows).toHaveLength(8);
 });
});
