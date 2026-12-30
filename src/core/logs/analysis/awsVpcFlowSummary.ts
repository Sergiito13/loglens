import type {LogEntry} from '../parsers/types';
import {VPC_CATEGORIES,type VpcCategory} from '../parsers/awsVpcFlow.parser';
export const rankKeys=['interfaceId','protocol','source','destination','destinationPort'] as const;
type RankKey=typeof rankKeys[number];
export interface VpcRank{name:string;count:number;line:number}
export interface AwsVpcFlowSummary{
 records:number;categories:Record<VpcCategory,number>;bytes:string;packets:string;byteRecords:number;packetRecords:number;
 rankings:Record<RankKey,VpcRank[]>;missing:Record<RankKey,number>;omitted:Record<RankKey,number>;
}
const init=<K extends string,V>(keys:readonly K[],create:()=>V)=>Object.fromEntries(keys.map(key=>[key,create()])) as Record<K,V>;
export class AwsVpcFlowAggregator{
 private records=0;
 private categories=init(VPC_CATEGORIES,()=>0);
 private bytes=0n;private packets=0n;private byteRecords=0;private packetRecords=0;
 private rankings=init(rankKeys,()=>new Map<string,VpcRank>());
 private missing=init(rankKeys,()=>0);private omitted=init(rankKeys,()=>0);
 add(entry:LogEntry){
  const m=entry.metadata;this.records++;this.categories[m.category as VpcCategory]++;
  if(typeof m.bytes==='string'){this.bytes+=BigInt(m.bytes);this.byteRecords++;}
  if(typeof m.packets==='string'){this.packets+=BigInt(m.packets);this.packetRecords++;}
  for(const key of rankKeys){
   const value=m[key];if(typeof value!=='string'){this.missing[key]++;continue;}
   const map=this.rankings[key],existing=map.get(value);
   if(existing)existing.count++;
   else if(map.size<512)map.set(value,{name:value,count:1,line:entry.lineNumber});
   else this.omitted[key]++;
  }
 }
 result():AwsVpcFlowSummary{return {records:this.records,categories:{...this.categories},bytes:this.bytes.toString(),packets:this.packets.toString(),byteRecords:this.byteRecords,packetRecords:this.packetRecords,rankings:Object.fromEntries(rankKeys.map(key=>[key,[...this.rankings[key].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8).map(item=>({...item}))])) as Record<RankKey,VpcRank[]>,missing:{...this.missing},omitted:{...this.omitted}};}
}
