import type { LogEntry } from '../parsers/types';
import type { PostfixCategory } from '../parsers/postfix.parser';
export interface PostfixGroup {name:string; count:number; firstLine:number}
class Ranking {
  private groups = new Map<string,PostfixGroup>();
  private omitted = 0;
  add(value:unknown,line:number) {
    if(typeof value!=='string'||!value)return;
    const existing=this.groups.get(value);
    if(existing)existing.count++;
    else if(this.groups.size<500)this.groups.set(value,{name:value,count:1,firstLine:line});
    else this.omitted++;
  }
  result(){return {rows:[...this.groups.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine).slice(0,12),omitted:this.omitted};}
}
export class PostfixAggregator {
  private records=0;
  private deliveryRecords=0;
  private undated=0;
  private categories:Record<PostfixCategory,number>={sent:0,deferred:0,bounced:0,expired:0,rejected:0,rejectWarning:0,warning:0,error:0,other:0};
  private groups={postfixProcess:new Ranking(),queueId:new Ranking(),dsn:new Ranking(),host:new Ranking()};
  private recent:Array<{line:number;category:PostfixCategory;sourceTime:string|null;process:string;queueId:string|null;dsn:string|null}>=[];
  add(entry:LogEntry) {
    const m=entry.metadata, category=m.category as PostfixCategory;
    this.records++;
    this.categories[category]++;
    if(m.deliveryStatus!==null)this.deliveryRecords++;
    if(!entry.timestamp)this.undated++;
    for(const [field,ranking] of Object.entries(this.groups))ranking.add(m[field],entry.lineNumber);
    this.recent.push({line:entry.lineNumber,category,sourceTime:typeof m.sourceTime==='string'?m.sourceTime:null,process:String(m.postfixProcess),queueId:typeof m.queueId==='string'?m.queueId:null,dsn:typeof m.dsn==='string'?m.dsn:null});
    if(this.recent.length>10)this.recent.shift();
  }
  result(){return {records:this.records,deliveryRecords:this.deliveryRecords,undated:this.undated,categories:{...this.categories},
    process:this.groups.postfixProcess.result(),queueId:this.groups.queueId.result(),dsn:this.groups.dsn.result(),host:this.groups.host.result(),recent:[...this.recent].reverse()};}
}
export type PostfixSummary=ReturnType<PostfixAggregator['result']>;
