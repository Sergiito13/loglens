import type { SyslogGroup } from '../../../../core/logs/analysis/syslogSummary';
const nf=new Intl.NumberFormat('es-ES');

export function SyslogIncidentRanking({title,description,groups,onOpen,omitted=0,levelOnly=false}:{
 title:string;description:string;groups:SyslogGroup[];omitted?:number;levelOnly?:boolean;
 onOpen:(group:SyslogGroup,button:HTMLButtonElement,level?:string)=>void;
}){
 const max=Math.max(1,...groups.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}>
   <div className="ll-slg-heading"><div><h2>{title}</h2><p>{description}</p></div><span>PRI</span></div>
   {groups.length?<ol className="ll-slg-list">{groups.map(g=><li className="ll-slg-group" key={g.name}>
     <button type="button" className="ll-slg-row" onClick={e=>onOpen(g,e.currentTarget)}>
       <span className="ll-slg-body"><code>{g.name}</code><span className="ll-slg-track"><i className="ll-slg-error" style={{width:g.errors/max*100+'%'}}/><i className="ll-slg-warning" style={{width:g.warnings/max*100+'%'}}/><i className="ll-slg-other" style={{width:(g.count-g.errors-g.warnings)/max*100+'%'}}/></span></span>
       <strong>{nf.format(g.count)}</strong>
     </button>
     {!levelOnly&&<><button type="button" className="ll-slg-count ll-slg-count-error" disabled={!g.errors} aria-label={'Ver errores de '+g.name} onClick={e=>onOpen(g,e.currentTarget,'@syslog-errors')}>{g.errors}</button>
       <button type="button" className="ll-slg-count ll-slg-count-warning" disabled={!g.warnings} aria-label={'Ver avisos de '+g.name} onClick={e=>onOpen(g,e.currentTarget,'WARNING')}>{g.warnings}</button></>}
   </li>)}</ol>:<p className="ll-dash-empty">Sin datos identificables.</p>}
   <p className="ll-slg-legend"><span><i className="ll-slg-error"/>Errores</span><span><i className="ll-slg-warning"/>Avisos</span><span><i className="ll-slg-other"/>Resto</span></p>
   {omitted>0&&<p className="ll-dash-note">{nf.format(omitted)} eventos de grupos fuera del límite; incluidos en totales.</p>}
 </section>;
}