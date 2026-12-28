import type { LogEntry } from '../parsers/types';
type Row={name:string;count:number;firstLine:number};
class Rank {
  private readonly rows=new Map<string,Row>();private omitted=0;
  add(value:unknown,line:number){
    if(typeof value!=='string')return;
    const row=this.rows.get(value);
    if(row)row.count++;
    else if(this.rows.size<500)this.rows.set(value,{name:value,count:1,firstLine:line});
    else this.omitted++;
  }
  result(){const rows=[...this.rows.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine);
    return {rows:rows.slice(0,8),omitted:this.omitted+rows.slice(8).reduce((sum,row)=>sum+row.count,0)};}
}
export function acceptsAuditWindow(value:string){
  if(!/^\d{1,15}:\d{1,15}$/u.test(value))return false;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<end;
}
export function matchesAuditWindow(entry:LogEntry,value:string){
  if(!entry.timestamp||!acceptsAuditWindow(value))return false;
  const [start,end]=value.split(':').map(Number),time=Date.parse(entry.timestamp);
  return time>=start&&time<end;
}
export class LinuxAuditdDiagnostics {
  private readonly ranks={auid:new Rank(),uid:new Rank(),exe:new Rank(),comm:new Rank(),pathName:new Rank(),syscallIdentity:new Rank()};
  private readonly syscall={success:0,failure:0,mixed:0,unknown:0};
  private readonly avc={denied:0,granted:0,unknown:0};
  add(entry:LogEntry){
    for(const [key,rank] of Object.entries(this.ranks))rank.add(entry.metadata[key],entry.lineNumber);
    if(entry.metadata.recordType==='SYSCALL'){
      const value=entry.metadata.syscallOutcome;
      if(value==='success'||value==='failure'||value==='mixed')this.syscall[value]++;else this.syscall.unknown++;
    }
    if(entry.metadata.recordType==='AVC'){
      const decision=entry.metadata.avcDecision;
      if(decision==='denied'||decision==='granted')this.avc[decision]++;else this.avc.unknown++;
    }
  }
  result(){return {syscall:{...this.syscall},avc:{...this.avc},auid:this.ranks.auid.result(),uid:this.ranks.uid.result(),exe:this.ranks.exe.result(),
    comm:this.ranks.comm.result(),pathName:this.ranks.pathName.result(),syscallIdentity:this.ranks.syscallIdentity.result()};}
}
export type LinuxAuditdDiagnosticsSummary=ReturnType<LinuxAuditdDiagnostics['result']>;
