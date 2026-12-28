import { describe,expect,it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { processLogFile } from '../processing/processLogFile';
import { LinuxAuditdAggregator } from './linuxAuditdSummary';

describe('Auditd passive diagnostic filters',()=>{
 const adapter=getEditorAdapter('linux-auditd');
 it('separates native syscall results, AVC decision and exact event group across interleaved records',async()=>{
   const base='1700000000.123:42';
   const file=new File([
     'node=lab-a type=SYSCALL msg=audit('+base+'): arch=c000003e syscall=0 success=yes auid=1000 uid=1000 comm="demo" exe="/srv/demo/app"\n',
     'node=lab-b type=SYSCALL msg=audit('+base+'): arch=40000003 syscall=0 success=no auid=4294967295 uid=0 comm="demo" exe="/srv/demo/app"\n',
     'malformed synthetic\n',
     'node=lab-a type=AVC msg=audit('+base+'): avc: denied { read } for name="demo.txt"\n',
     'node=lab-a type=PATH msg=audit('+base+'): item=0 name="/srv/demo/a.txt"\n',
     'node=lab-b type=PATH msg=audit('+base+'): item=0 name="/srv/demo/b.txt"\n',
     'type=AVC msg=audit('+base+'): avc: granted { read } for name="demo.txt"\n',
     'node=lab-a type=USER_LOGIN msg=audit(1700000000.124:43): msg=\'res=success\'\n',
     'node=lab-a type=SYSCALL msg=audit(1700000000.124:43): success=no uid=1000 syscall=0\n',
     'node=lab-a type=SYSCALL msg=audit(1700000001.124:44): note="success=no uid=42" arch=c000003e syscall=0',
   ],'audit.log');
   const result=await processLogFile(file);
   expect(result.invalidLines).toBe(1);
   const summary=result.linuxAuditd!;
   expect(summary).toMatchObject({records:9,groupedEvents:5,recordsWithoutHost:1,
     outcomes:{success:1,failure:1,mixed:1,unknown:2},diagnostics:{
       syscall:{success:1,failure:2,mixed:0,unknown:1},avc:{denied:1,granted:1,unknown:0},
       auid:{rows:[{name:'1000',count:1},{name:'4294967295',count:1}]},
       syscallIdentity:{rows:[{name:'c000003e:0',count:2},{name:'40000003:0',count:1}]}}});
   const lines=(filters:Record<string,string>)=>scanMatches(file,{text:'',problem:null,filters},adapter);
   expect(await lines({auditRecord:'valid'})).toEqual([1,2,4,5,6,7,8,9,10]);
   expect(await lines({auditGrouped:'success'})).toEqual([1,4,5]);
   expect(await lines({auditGrouped:'failure'})).toEqual([2,6]);
   expect(await lines({auditGrouped:'mixed'})).toEqual([8,9]);
   expect(await lines({auditGrouped:'unknown'})).toEqual([7,10]);
   expect(await lines({auditGrouped:'success',auditType:'PATH'})).toEqual([5]);
   expect(await lines({auditSyscallOutcome:'failure'})).toEqual([2,9]);
   expect(await lines({auditAvc:'denied'})).toEqual([4]);
   expect(await lines({auditAuid:'4294967295'})).toEqual([2]);
   expect(await lines({auditUid:'1000'})).toEqual([1,9]);
   expect(await lines({auditExe:'/srv/demo/app'})).toEqual([1,2]);
   expect(await lines({auditComm:'demo'})).toEqual([1,2]);
   expect(await lines({auditPath:'/srv/demo/a.txt'})).toEqual([5]);
   expect(await lines({auditSyscall:'c000003e:0'})).toEqual([1,10]);
   expect(await lines({auditRecord:'no-host'})).toEqual([7]);
   const start=1700000000000;
   expect(await lines({auditWindow:start+':'+(start+1000)})).toEqual([1,2,4,5,6,7,8,9]);
   expect(result.reportAnalysis?.errorCount).toBe(0);
 });
 it('handles empty state and does not infer a decision from arbitrary text or conflicting fields',()=>{
   const a=new LinuxAuditdAggregator();
   expect(a.result()).toMatchObject({records:0,diagnostics:{syscall:{success:0,failure:0,mixed:0,unknown:0},avc:{denied:0,granted:0,unknown:0}}});
   for(const [i,raw] of [
     'type=AVC msg=audit(1700000000.123:1): note="avc: denied { read }"',
     'type=SYSCALL msg=audit(1700000000.123:2): uid=1000 uid=1001 arch=c000003e syscall=0 syscall=1 comm="demo"',
     'type=PATH msg=audit(1700000000.123:3): name="literal" name="different"',
   ].entries())a.add(adapter.parser.parseLine(raw,i+1)!);
   const d=a.result().diagnostics;
   expect(d).toMatchObject({avc:{unknown:1},syscall:{unknown:1},uid:{rows:[]},syscallIdentity:{rows:[]},pathName:{rows:[]}});
 });
});
