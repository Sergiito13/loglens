import type { LogEntry } from '../parsers/types';
import { eveActionKey, eveExactText, eveSeverityKey, eveVerdictKey, isEveAlert } from '../parsers/suricataEve.parser';

export interface EveGroup { name:string; count:number; alerts:number; firstLine:number }
export interface EveRanking { rows:EveGroup[]; omitted:number }
export interface EveAlertRow {
  line:number; timestamp:string|null; priority:string; signature:string; source:string; destination:string;
  signatureId:number|null; category:string; action:string; verdict:string; flowId:string|null;
}
export interface SuricataEveSummary {
  events:number; alerts:number; priorityOne:number; ruleBlocked:number; verdictDrops:number; nonAlerts:number;
  eventTypes:EveRanking; priorities:EveRanking; actions:EveRanking; verdicts:EveRanking;
  signatures:EveRanking; categories:EveRanking; sources:EveRanking; destinations:EveRanking;
  protocols:EveRanking; flows:EveRanking; eventsWithFlow:number;
  latestAlerts:EveAlertRow[];
}
class Groups {
  private readonly groups=new Map<string,EveGroup>();
  private omitted=0;
  add(name:unknown,entry:LogEntry,isAlert:boolean) {
    if(typeof name!=='string' || name.length===0) return;
    if(!eveExactText(name)){this.omitted++;return;}
    const current=this.groups.get(name);
    if(current){ current.count++; if(isAlert) current.alerts++; }
    else if(this.groups.size<500)this.groups.set(name,{name,count:1,alerts:isAlert?1:0,firstLine:entry.lineNumber});
    else this.omitted++;
  }
  result(alertFirst=false):EveRanking {
    return {rows:[...this.groups.values()].sort((a,b)=>(alertFirst?b.alerts-a.alerts:0)||b.count-a.count||a.firstLine-b.firstLine).slice(0,8),omitted:this.omitted};
  }
}
function endpoint(entry:LogEntry,side:'src'|'dest'):string {
  const ip=entry.metadata[side+'Ip'], port=entry.metadata[side+'Port'];
  if(typeof ip!=='string')return 'No consta';
  return typeof port==='number'?(ip.includes(':')?'['+ip+']':ip)+':'+port:ip;
}
export class SuricataEveAggregator {
  private events=0;
  private alerts=0;
  private priorityOne=0;
  private ruleBlocked=0;
  private verdictDrops=0;
  private eventsWithFlow=0;
  private eventTypes=new Groups();
  private priorities=new Groups();
  private actions=new Groups();
  private verdicts=new Groups();
  private signatures=new Groups();
  private categories=new Groups();
  private sources=new Groups();
  private destinations=new Groups();
  private protocols=new Groups();
  private flows=new Groups();
  private latestAlerts:EveAlertRow[]=[];
  add(entry:LogEntry) {
    this.events++;
    const alert=isEveAlert(entry);
    this.eventTypes.add(entry.metadata.eventType,entry,alert);
    this.sources.add(entry.metadata.srcIp,entry,alert);
    this.destinations.add(entry.metadata.destIp,entry,alert);
    this.protocols.add(entry.metadata.protocol,entry,alert);
    if(typeof entry.metadata.flowId==='string'){
      this.eventsWithFlow++;
      this.flows.add(entry.metadata.flowId,entry,alert);
    }
    if(!alert)return;
    this.alerts++;
    if(entry.metadata.severity===1)this.priorityOne++;
    const action=eveActionKey(entry), verdict=eveVerdictKey(entry), priority=eveSeverityKey(entry);
    if(action==='blocked')this.ruleBlocked++;
    if(verdict==='drop')this.verdictDrops++;
    this.priorities.add(priority,entry,true);
    this.actions.add(action,entry,true);
    this.verdicts.add(verdict,entry,true);
    this.signatures.add(entry.metadata.signature,entry,true);
    this.categories.add(entry.metadata.category,entry,true);
    this.latestAlerts.push({
      line:entry.lineNumber, timestamp:entry.timestamp, priority,
      signature:entry.message.slice(0,512), signatureId:typeof entry.metadata.signatureId==='number'?entry.metadata.signatureId:null,
      category:typeof entry.metadata.category==='string'?entry.metadata.category:'No consta',
      source:endpoint(entry,'src'), destination:endpoint(entry,'dest'), action, verdict,
      flowId:typeof entry.metadata.flowId==='string'?entry.metadata.flowId:null,
    });
    this.latestAlerts.sort((a,b)=>(b.timestamp??'').localeCompare(a.timestamp??'')||b.line-a.line);
    if(this.latestAlerts.length>10)this.latestAlerts.pop();
  }
  result():SuricataEveSummary {
    return {
      events:this.events,alerts:this.alerts,priorityOne:this.priorityOne,ruleBlocked:this.ruleBlocked,
      verdictDrops:this.verdictDrops,nonAlerts:this.events-this.alerts,
      eventTypes:this.eventTypes.result(),priorities:this.priorities.result(),actions:this.actions.result(),verdicts:this.verdicts.result(),
      signatures:this.signatures.result(),categories:this.categories.result(),sources:this.sources.result(true),
      destinations:this.destinations.result(true),protocols:this.protocols.result(),flows:this.flows.result(true),
      eventsWithFlow:this.eventsWithFlow,latestAlerts:[...this.latestAlerts],
    };
  }
}
