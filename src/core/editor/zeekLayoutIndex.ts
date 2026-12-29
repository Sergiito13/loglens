import { createZeekConnLineReader, type ZeekLayout } from '../logs/parsers/zeekConn.parser';
import { scanLines } from '../logs/processing/scanLines';

const MAX_LAYOUT_CHANGES=1024;
/** Keep only immutable snapshots of layout changes, not log row contents. */
export async function buildZeekLayoutIndex(file:Blob,chunkSize?:number) {
  const read=createZeekConnLineReader(),changes:Array<{line:number;layout:ZeekLayout}>=[];
  const initial=read.layout();
  let previous=JSON.stringify(initial),cutoff=Infinity;
  await scanLines(file,(raw,line)=>{
    if(!raw.replace(/^\uFEFF/u,'').startsWith('#'))return;
    read(raw,line);
    const layout=read.layout(),key=JSON.stringify(layout);
    if(key===previous)return;
    if(changes.length===MAX_LAYOUT_CHANGES){cutoff=line;return false;}
    previous=key;changes.push({line,layout});
  },{chunkSize});
  return (line:number):ZeekLayout|null=>{
    if(line>=cutoff)return null;
    let low=0,high=changes.length;
    while(low<high){
      const mid=Math.floor((low+high)/2);
      if(changes[mid].line<line)low=mid+1;else high=mid;
    }
    return changes[low-1]?.layout??initial;
  };
}
