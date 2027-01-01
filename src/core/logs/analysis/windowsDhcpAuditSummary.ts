import type { LogEntry } from '../parsers/types';
// Native audit codes, not Event Viewer IDs. Other codes retain their numeric value.
const eventLabels:Readonly<Record<string,string>>={
  '0':'Inicio del registro','1':'Fin del registro','2':'Pausa del registro','10':'Asignación','11':'Renovación','12':'Liberación','13':'Dirección en uso','14':'Pool agotado','15':'Concesión denegada','16':'Concesión eliminada','17':'Expiración sin borrar DNS','18':'Expiración con borrado DNS','20':'Asignación BOOTP','21':'Asignación BOOTP dinámica','22':'Pool BOOTP agotado','23':'Eliminación BOOTP','24':'Inicio de limpieza','25':'Estadísticas de limpieza','30':'Solicitud de actualización DNS','31':'Actualización DNS fallida','32':'Actualización DNS correcta','33':'Descarte por política NAP','34':'Cola DNS agotada','35':'Solicitud DNS fallida','36':'Descartado por estado failover o hash de cliente',
};
export const dhcpEventLabel=(id:string)=>eventLabels[id] ? id+' · '+eventLabels[id] : id;
export interface DhcpGroup {name:string;count:number;firstLine:number}
class Ranking {
  private groups=new Map<string,DhcpGroup>();
  private omitted=0;
  add(value:unknown,line:number){
    if(typeof value!=='string'||!value)return;
    const existing=this.groups.get(value);
    if(existing)existing.count++;
    else if(this.groups.size<500&&value.length<=512)this.groups.set(value,{name:value,count:1,firstLine:line});
    else this.omitted++;
  }
  result(){return {rows:[...this.groups.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine).slice(0,12),omitted:this.omitted};}
}
export class WindowsDhcpAuditAggregator {
  private records=0;
  private withIp=0;
  private withHost=0;
  private withMac=0;
  private events=new Ranking();
  private addresses=new Ranking();
  private hosts=new Ranking();
  private macs=new Ranking();
  private recent:Array<{line:number;eventId:string;description:string;sourceTime:string;ipAddress:string|null}>=[];
  add(entry:LogEntry){
    const m=entry.metadata;
    this.records++;
    if(m.ipAddress)this.withIp++;
    if(m.hostName)this.withHost++;
    if(m.macAddress)this.withMac++;
    this.events.add(m.eventId,entry.lineNumber);
    this.addresses.add(m.ipAddress,entry.lineNumber);
    this.hosts.add(m.hostName,entry.lineNumber);
    this.macs.add(m.macAddress,entry.lineNumber);
    this.recent.push({line:entry.lineNumber,eventId:String(m.eventId),description:entry.message.slice(0,512),sourceTime:String(m.sourceTime),ipAddress:typeof m.ipAddress==='string'?m.ipAddress:null});
    if(this.recent.length>10)this.recent.shift();
  }
  result(){return {records:this.records,withIp:this.withIp,withHost:this.withHost,withMac:this.withMac,events:this.events.result(),addresses:this.addresses.result(),hosts:this.hosts.result(),macs:this.macs.result(),recent:[...this.recent].reverse()};}
}
export type WindowsDhcpAuditSummary=ReturnType<WindowsDhcpAuditAggregator['result']>;
