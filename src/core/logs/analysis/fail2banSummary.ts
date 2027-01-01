import type { LogEntry } from '../parsers/types';
import { fail2banCategories, type Fail2banCategory } from '../parsers/fail2ban.parser';
export type Fail2banRank={name:string;count:number;line:number;events?:Record<Fail2banCategory,number>};
const keys=['jail','subject','module'] as const;
type RankKey=typeof keys[number];
const init=<K extends string,V>(ks:readonly K[],fn:()=>V)=>Object.fromEntries(ks.map(k=>[k,fn()])) as Record<K,V>;
export interface Fail2banSummary {
 records:number;categories:Record<Fail2banCategory,number>;
 rankings:Record<RankKey,Fail2banRank[]>;missing:Record<RankKey,number>;omitted:Record<RankKey,number>;
 recent:{line:number;category:Fail2banCategory;jail:string|null;subject:string|null;timestamp:string|null}[];
}
export class Fail2banAggregator {
 private records=0;
 private readonly categories=init(fail2banCategories,()=>0);
 private readonly maps=init(keys,()=>new Map<string,Fail2banRank>());
 private readonly missing=init(keys,()=>0);
 private readonly omitted=init(keys,()=>0);
 private readonly recent:Fail2banSummary['recent']=[];
 add(entry:LogEntry){
  this.records++;
  const category=entry.metadata.category as Fail2banCategory;
  if(fail2banCategories.includes(category))this.categories[category]++;
  for(const key of keys){
   const value=entry.metadata[key];
   if(typeof value!=='string'||!value){this.missing[key]++;continue;}
   const map=this.maps[key], previous=map.get(value);
   if(previous){previous.count++;if(previous.events)previous.events[category]++;}
   else if(map.size<512){const events=key==='jail'?init(fail2banCategories,()=>0):undefined;if(events)events[category]++;map.set(value,{name:value,count:1,line:entry.lineNumber,events});}
   else this.omitted[key]++;
  }
  if(category!=='other'){
   this.recent.unshift({line:entry.lineNumber,category,jail:typeof entry.metadata.jail==='string'?entry.metadata.jail:null,subject:typeof entry.metadata.subject==='string'?entry.metadata.subject:null,timestamp:entry.timestamp});
   if(this.recent.length>8)this.recent.pop();
  }
 }
 result():Fail2banSummary {
  return {records:this.records,categories:{...this.categories},missing:{...this.missing},omitted:{...this.omitted},rankings:Object.fromEntries(keys.map(k=>[k,[...this.maps[k].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8)])) as Fail2banSummary['rankings'],recent:[...this.recent]};
 }
}