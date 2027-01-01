import {createWindowsFirewallLineReader,type WindowsFirewallLayout} from '../logs/parsers/windowsFirewall.parser';
import {scanLines} from '../logs/processing/scanLines';
export async function buildWindowsFirewallLayoutIndex(file:Blob,chunkSize?:number){
  const read=createWindowsFirewallLineReader(),initial=read.layout();
  const changes:{line:number;layout:WindowsFirewallLayout}[]=[];let previous='',cutoff=Infinity;
  await scanLines(file,(raw,line)=>{
    if(!/^\s*#(?:Fields|Software|Time Format):/iu.test(raw))return;
    read(raw,line);const layout=read.layout(),key=JSON.stringify([layout.timezone,layout.fields?[...layout.fields]:null]);
    if(key===previous)return;if(changes.length>=1024){cutoff=line;return false;}
    previous=key;changes.push({line,layout});
  },{chunkSize});
  return (line:number):WindowsFirewallLayout|null=>{if(line>=cutoff)return null;let lo=0,hi=changes.length;while(lo<hi){const mid=Math.floor((lo+hi)/2);if(changes[mid].line<line)lo=mid+1;else hi=mid;}return changes[lo-1]?.layout??initial;};
}
