import type { LogEntry } from '../parsers/types';
const MAX_KEYS=512, MAX_VISIBLE=8, MAX_KEY_LENGTH=4096;
const validText=(value:unknown,max=512):value is string=>typeof value==='string'&&value.length<=max&&value.trim().length>0&&!/[\r\n]/u.test(value);
const validLine=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=9999999999;
type Signature = { key:string; script:string; fn:string; file:string; sourceLine:number; count:number; firstLine:number };
type Frame = Omit<Signature,'script'>;
type PoolScript = { key:string; pool:string; script:string; count:number; firstLine:number };

function tuple(parts:unknown[]) { const key=JSON.stringify(parts);return key.length<=MAX_KEY_LENGTH?key:null; }
export function fpmFrameKey(entry:LogEntry) {
  const { topFunction,topFile,topLine }=entry.metadata;
  return validText(topFunction)&&validText(topFile)&&validLine(topLine)?tuple([topFunction,topFile,topLine]):null;
}
export function fpmSignatureKey(entry:LogEntry) {
  const { script,topFunction,topFile,topLine }=entry.metadata;
  return validText(script)&&validText(topFunction)&&validText(topFile)&&validLine(topLine)?tuple([script,topFunction,topFile,topLine]):null;
}
export function acceptsFpmKey(value:string,signature:boolean) {
  if(value.length>MAX_KEY_LENGTH)return false;
  try {
    const parts:unknown=JSON.parse(value);
    if(!Array.isArray(parts)||parts.length!==(signature?4:3)||JSON.stringify(parts)!==value)return false;
    return parts.slice(0,-1).every(v=>validText(v))&&validLine(parts.at(-1));
  }catch{return false;}
}
export function acceptsFpmWindow(value:string) {
  if(!/^-?\d{1,15}:-?\d{1,15}$/u.test(value))return false;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<end;
}
export function matchesFpmWindow(entry:LogEntry,value:string) {
  if(!acceptsFpmWindow(value)||typeof entry.metadata.wallTimeMs!=='number')return false;
  const [start,end]=value.split(':').map(Number);
  return entry.metadata.wallTimeMs>=start&&entry.metadata.wallTimeMs<end;
}

class Ranked<T extends {key:string;count:number;firstLine:number}> {
  private readonly rows=new Map<string,T>(); private omitted=0;
  add(key:string|null, create:(key:string)=>T) {
    if(key===null){this.omitted++;return;}
    const current=this.rows.get(key);
    if(current)current.count++;
    else if(this.rows.size<MAX_KEYS)this.rows.set(key,create(key));
    else this.omitted++;
  }
  result(){
    const rows=[...this.rows.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine);
    return {rows:rows.slice(0,MAX_VISIBLE),omitted:this.omitted+rows.slice(MAX_VISIBLE).reduce((sum,row)=>sum+row.count,0)};
  }
}
/** Count observed snapshots, never elapsed durations or distinct requests. */
export class PhpFpmSlowDiagnostics {
  private readonly frames=new Ranked<Frame>();
  private readonly signatures=new Ranked<Signature>();
  private readonly poolScripts=new Ranked<PoolScript>();
  private withFrames=0;
  private withoutFrames=0;
  private partialFailures=0;
  add(entry:LogEntry){
    const {pool,script,topFunction,topFile,topLine,frames,dumpFailed}=entry.metadata;
    if(typeof pool==='string'&&typeof script==='string')this.poolScripts.add(validText(pool,128)&&validText(script)?tuple([pool,script]):null,
      key=>({key,pool,script,count:1,firstLine:entry.lineNumber}));
    if(Number(frames)>0){this.withFrames++;if(dumpFailed===true)this.partialFailures++;}
    else this.withoutFrames++;
    if(Number(frames)>0){
      const f=String(topFunction??''), file=String(topFile??''), sourceLine=Number(topLine);
      this.frames.add(fpmFrameKey(entry),key=>({key,fn:f,file,sourceLine,count:1,firstLine:entry.lineNumber}));
      this.signatures.add(fpmSignatureKey(entry),key=>({key,script:String(script??''),fn:f,file,sourceLine,count:1,firstLine:entry.lineNumber}));
    }
  }
  result(){return {withFrames:this.withFrames,withoutFrames:this.withoutFrames,partialFailures:this.partialFailures,
    frames:this.frames.result(),signatures:this.signatures.result(),poolScripts:this.poolScripts.result()};}
}
export type PhpFpmSlowDiagnosticsSummary=ReturnType<PhpFpmSlowDiagnostics['result']>;
