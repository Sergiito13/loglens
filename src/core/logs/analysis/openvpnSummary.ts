import type { LogEntry } from '../parsers/types';
import { openvpnCategories, type OpenvpnCategory } from '../parsers/openvpn.parser';
const keys=['reason','username','peer','endpoint'] as const;
type RankKey=typeof keys[number];
export type OpenvpnRank={name:string;count:number;line:number};
const init=<K extends string,V>(ks:readonly K[],fn:()=>V)=>Object.fromEntries(ks.map(k=>[k,fn()])) as Record<K,V>;
export interface OpenvpnSummary {
 records:number; categories:Record<OpenvpnCategory,number>; explicitZone:number;
 rankings:Record<RankKey,OpenvpnRank[]>; missing:Record<RankKey,number>; omitted:Record<RankKey,number>;
 latestErrors:{line:number;reason:string;timestamp:string|null}[];
}
export class OpenvpnAggregator {
 private records=0;
 private explicitZone=0;
 private readonly categories=init(openvpnCategories,()=>0);
 private readonly maps=init(keys,()=>new Map<string,OpenvpnRank>());
 private readonly missing=init(keys,()=>0);
 private readonly omitted=init(keys,()=>0);
 private readonly latestErrors:OpenvpnSummary['latestErrors']=[];
 add(entry:LogEntry){
  this.records++;
  const category=entry.metadata.category as OpenvpnCategory;
  if(openvpnCategories.includes(category))this.categories[category]++;
  if(entry.metadata.explicitZone)this.explicitZone++;
  for(const key of keys){
   const value=entry.metadata[key];
   if(typeof value!=='string'||!value){this.missing[key]++;continue;}
   const map=this.maps[key], previous=map.get(value);
   if(previous)previous.count++;
   else if(map.size<512)map.set(value,{name:value,count:1,line:entry.lineNumber});
   else this.omitted[key]++;
  }
  if(entry.level==='ERROR'){
   this.latestErrors.unshift({line:entry.lineNumber,reason:String(entry.metadata.reason),timestamp:entry.timestamp});
   if(this.latestErrors.length>8)this.latestErrors.pop();
  }
 }
 result():OpenvpnSummary {
  return {records:this.records,explicitZone:this.explicitZone,categories:{...this.categories},missing:{...this.missing},omitted:{...this.omitted},rankings:Object.fromEntries(keys.map(k=>[k,[...this.maps[k].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8)])) as OpenvpnSummary['rankings'],latestErrors:[...this.latestErrors]};
 }
}