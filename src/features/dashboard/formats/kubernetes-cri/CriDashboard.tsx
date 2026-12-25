import { useState } from 'react';
import { CRI_NAME } from '../../../../core/logs/parsers/cri.parser';
import type { CriSummary } from '../../../../core/logs/analysis/criSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { ContainerStreamTimeline } from '../docker-json-file/DockerJsonDashboard';
import '../windows-event-xml/WindowsEventXmlDashboard.css';
import '../syslog/SyslogDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
const nf=new Intl.NumberFormat('es-ES');
export function CriDashboard({file,result,summary,onNewFile}:DashboardProps & {summary:CriSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{CRI_NAME}</h1>
      <p>Salida nativa de contenedores: P fragmento, F final. stderr no indica severidad.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>CRI · {formatFileSize(file.size)}</span>
        {result.invalidLines>0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics ll-win-metrics" aria-label="Resumen Kubernetes CRI">
      <MetricCard label="Líneas físicas" value={summary.physical} detail="Registros CRI válidos" icon="file" tone="violet"/>
      <MetricCard label="Mensajes finalizados" value={summary.complete} detail="Secuencias observadas con F" icon="trend" tone="purple"/>
      <MetricCard label="Reagrupados" value={summary.assembled} detail="Secuencias P…F" icon="file" tone="violet"/>
      <MetricCard label="Incompletos" value={summary.incomplete} detail="Secuencias sin F observado" icon="warning" tone="orange"/>
    </section>
    <p className="ll-dash-muted">{nf.format(summary.partialLines)} líneas con P. La actividad UTC representa solo mensajes finalizados observados.</p>
    <div className="ll-syslog-overview">
      <ContainerStreamTimeline temporal={summary.temporal}/>
      <section className="ll-dash-panel"><div className="ll-dash-panel-heading"><div><h2>Flujos</h2><p>Mensajes finalizados; abrir líneas físicas por flujo.</p></div></div>
        <ol className="ll-syslog-ranking">{(['stdout','stderr'] as const).map(stream=><li key={stream}><button type="button" className="ll-syslog-row" onClick={event=>setEditor({trigger:event.currentTarget,filters:{stream}})}><code>{stream}</code><strong>{nf.format(summary[stream])}</strong></button></li>)}</ol>
      </section>
      <section className="ll-dash-panel" aria-label="Últimos mensajes"><div className="ll-dash-panel-heading"><div><h2>Últimos mensajes</h2><p>Origen observado; abrir la primera línea física.</p></div></div>
        <ol className="ll-syslog-ranking">{summary.recent.map(record=><li key={record.line}><button type="button" className="ll-syslog-row" onClick={event=>setEditor({trigger:event.currentTarget,line:record.line})}>
          <span className="ll-syslog-row-main"><code>{record.stream} · {record.message}{record.truncated?'…':''}</code><small>{record.timestamp} · {record.complete?'Finalizado':'Incompleto'} · {nf.format(record.fragments)} líneas</small></span><span>Línea {nf.format(record.line)}{record.lastLine!==record.line?'–'+nf.format(record.lastLine):''}</span>
        </button></li>)}</ol>
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={CRI_NAME} problem={null} totalRecords={summary.physical} initialLine={editor.line} initialFilters={editor.filters}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
