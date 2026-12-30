import {useMemo,useState} from 'react';
import {VPC_NAME,VPC_CATEGORIES} from '../../../../core/logs/parsers/awsVpcFlow.parser';
import {rankKeys,type AwsVpcFlowSummary} from '../../../../core/logs/analysis/awsVpcFlowSummary';
import type {EditorFilterValues} from '../../../../core/editor/adapters/types';
import {formatFileSize} from '../../../../core/utils/formatFileSize';
import {LogExplorer} from '../../../explorer/LogExplorer';
import {DashboardHeader} from '../../components/DashboardHeader';
import {DashboardLayout} from '../../components/DashboardLayout';
import {MetricCard} from '../../components/MetricCard';
import type {DashboardProps} from '../../types';
import './AwsVpcFlowDashboard.css';
const nf=new Intl.NumberFormat('es-ES');
const labels={interfaceId:'Interfaces de red',protocol:'Protocolos IP',source:'IP de origen',destination:'IP de destino',destinationPort:'Puertos de destino'};
const descriptions={interfaceId:'Interfaces ENI observadas',protocol:'Número de protocolo, no servicio inferido',source:'Direcciones registradas como origen',destination:'Direcciones registradas como destino',destinationPort:'Puertos observados'};
type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues};
function size(n:bigint){const units=['B','KiB','MiB','GiB','TiB','PiB','EiB'];let i=0,d=1n;while(i<6&&n>=d*1024n){i++;d*=1024n;}const tenths=(n*10n+d/2n)/d;return nf.format(tenths/10n)+(tenths%10n?','+String(tenths%10n):'')+' '+units[i];}
export function AwsVpcFlowDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:AwsVpcFlowSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const open=(trigger:HTMLButtonElement,filters:EditorFilterValues)=>setEditor({trigger,filters});
 const choices=useMemo(()=>Object.fromEntries(rankKeys.map(key=>['vpc-'+key,summary.rankings[key].map(row=>({value:row.name,label:row.name}))])),[summary.rankings]);
 const metrics=[
 {label:'Registros',value:summary.records,detail:'Incluye estados de captura',icon:'file',tone:'violet',enabled:summary.records>0,filters:{vpcRecord:'all'}},
 {label:'Rechazos',value:summary.categories.REJECT,detail:'Reglas de red, no ataques inferidos',icon:'warning',tone:'orange',enabled:summary.categories.REJECT>0,filters:{vpcCategory:'REJECT'}},
 {label:'Bytes observados',value:summary.byteRecords?size(BigInt(summary.bytes)):'Sin datos',detail:nf.format(summary.byteRecords)+' registros con contador',icon:'download',tone:'purple',enabled:summary.byteRecords>0,filters:{vpcRecord:'bytes'}},
 {label:'Paquetes',value:summary.packetRecords?nf.format(BigInt(summary.packets)):'Sin datos',detail:nf.format(summary.packetRecords)+' registros con contador',icon:'trend',tone:'violet',enabled:summary.packetRecords>0,filters:{vpcRecord:'packets'}}
 ] as const;
 return <><DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{VPC_NAME}</h1><p>Observabilidad AWS · flujos IP y calidad de captura. Formato nativo v2.</p></div><div className="ll-dash-file ll-vpc-file"><strong>{file.name}</strong><span>VPC Flow Logs · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen AWS VPC">{metrics.map(({enabled,filters,...metric})=><div key={metric.label} className="ll-vpc-metric"><MetricCard {...metric}/><button type="button" className="ll-vpc-action" disabled={!enabled} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>open(e.currentTarget,filters)}/></div>)}</section>
 <div className="ll-vpc-panels">
 <section className="ll-dash-panel ll-vpc-wide"><div className="ll-vpc-heading"><div><h2>Decisiones de red y calidad de captura</h2><p>ACCEPT y REJECT son decisiones registradas. NODATA y SKIPDATA no representan conexiones.</p></div><b>LOG STATUS</b></div><div className="ll-vpc-stack">{VPC_CATEGORIES.filter(key=>summary.categories[key]>0).map(key=><button type="button" key={key} className={'ll-vpc-'+key} style={{flexGrow:summary.categories[key]}} aria-label={'Ver '+key} onClick={e=>open(e.currentTarget,{vpcCategory:key})}/>)}</div><div className="ll-vpc-status">{VPC_CATEGORIES.map(key=><button type="button" key={key} disabled={!summary.categories[key]} onClick={e=>open(e.currentTarget,{vpcCategory:key})}><small><i className={'ll-vpc-'+key}/>{key}</small><strong>{nf.format(summary.categories[key])}</strong></button>)}</div></section>
 {rankKeys.map(key=>{const rows=summary.rankings[key],peak=Math.max(1,...rows.map(row=>row.count));return <section className="ll-dash-panel" key={key}><div className="ll-vpc-heading"><div><h2>{labels[key]}</h2><p>{descriptions[key]}</p></div><b>{key.toUpperCase()}</b></div>{rows.length?<ol className="ll-vpc-rank">{rows.map(row=><li key={row.name}><button className="ll-vpc-rank-row" type="button" aria-label={'Ver '+labels[key]+': '+row.name} onClick={e=>open(e.currentTarget,{['vpc-'+key]:row.name})}><span className="ll-vpc-rank-body"><code>{row.name}</code><span className="ll-vpc-track"><i style={{width:row.count/peak*100+'%'}}/></span></span><strong>{nf.format(row.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin valores registrados.</p>}{summary.missing[key]>0&&<p className="ll-vpc-note">{nf.format(summary.missing[key])} sin dato.</p>}{summary.omitted[key]>0&&<p className="ll-vpc-note">Ranking parcial: {nf.format(summary.omitted[key])} registros omitidos.</p>}</section>;})}
 <section className="ll-dash-panel"><div className="ll-vpc-heading"><div><h2>Cobertura de tráfico</h2><p>Totales exactos de los contadores registrados. No se estiman los valores ausentes.</p></div><b>COBERTURA</b></div><div className="ll-vpc-traffic"><button type="button" disabled={!summary.byteRecords} onClick={e=>open(e.currentTarget,{vpcRecord:'bytes'})}><span>Bytes<small>{nf.format(summary.byteRecords)} registros</small></span><strong>{summary.byteRecords?nf.format(BigInt(summary.bytes)):'Sin datos'}</strong></button><button type="button" disabled={!summary.packetRecords} onClick={e=>open(e.currentTarget,{vpcRecord:'packets'})}><span>Paquetes<small>{nf.format(summary.packetRecords)} registros</small></span><strong>{summary.packetRecords?nf.format(BigInt(summary.packets)):'Sin datos'}</strong></button></div></section>
 </div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={VPC_NAME} problem={null} initialFilters={editor.filters} totalRecords={summary.records} filterChoices={choices} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}</>;
}
