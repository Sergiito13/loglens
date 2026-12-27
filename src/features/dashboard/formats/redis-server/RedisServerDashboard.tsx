import { useState } from 'react';
import { REDIS_SERVER_NAME, REDIS_ROLES } from '../../../../core/logs/parsers/redisServer.parser';
import { REDIS_TOPICS, type RedisGroup, type RedisServerSummary } from '../../../../core/logs/analysis/redisServerSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './RedisServerDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues };
type Open = (target: Target) => void;
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });

function RedisRanking({ title, groups, open, role = false, omitted = 0 }: {
  title: string; groups: RedisGroup[]; role?: boolean; omitted?: number; open: Open;
}) {
  const max = Math.max(1, ...groups.map(group => group.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-redis-heading"><div><h2>{title}</h2><p>{role ? 'Rol declarado en cada registro.' : 'Hasta 12 PID por volumen de registros.'}</p></div><span>{role ? 'ROLES' : 'PROCESOS'}</span></div>
    {groups.length ? <ol className="ll-redis-list">{groups.map(group => <li key={group.name}>
      <button type="button" className="ll-redis-row" onClick={event => open({trigger:event.currentTarget,filters:role?{role:group.name}:{pid:group.name}})}>
        <span className="ll-redis-body"><code>{role ? group.name + ' · ' + REDIS_ROLES[group.name as keyof typeof REDIS_ROLES] : 'PID ' + group.name}</code>
          <span className="ll-redis-track"><i style={{width:100*group.count/max+'%'}}/></span></span>
        <span className="ll-redis-amount"><strong>{nf.format(group.count)}</strong><small>{nf.format(group.warnings)} avisos</small></span><span aria-hidden="true">›</span>
      </button></li>)}</ol> : <p className="ll-dash-empty">Sin registros.</p>}
    {omitted > 0 && <p className="ll-dash-note">{nf.format(omitted)} registros no agrupados por límite de cardinalidad; incluidos en totales.</p>}
  </section>;
}

export function RedisServerDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: RedisServerSummary }) {
  const [editor,setEditor] = useState<Target|null>(null);
  const metrics = [
    {label:'Registros',value:summary.events,detail:'Prefijo nativo Redis',icon:'file',tone:'violet',filters:{redisRecord:'valid'}},
    {label:'Avisos',value:summary.levels.WARNING,detail:'Marcador # (WARNING)',icon:'warning',tone:'orange',filters:{redisLevel:'WARNING'}},
    {label:'Notice',value:summary.levels.NOTICE,detail:'Marcador * (NOTICE)',icon:'trend',tone:'purple',filters:{redisLevel:'NOTICE'}},
    {label:'Eventos operativos',value:summary.recognized,detail:'Mensajes nativos reconocidos',icon:'trend',tone:'violet',filters:{redisRecord:'recognized'}},
  ] as const;
  const max = Math.max(1,...summary.topics.map(group=>group.count));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{REDIS_SERVER_NAME}</h1>
      <p>Diagnóstico de persistencia, replicación, disponibilidad y procesos del servidor Redis.</p></div>
      <div className="ll-dash-file ll-redis-file"><strong>{file.name}</strong><span>redis-server · {formatFileSize(file.size)}</span>
        {result.invalidLines>0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics" aria-label="Resumen Redis Server">
      {metrics.map(({filters,...metric})=><div className="ll-redis-metric" key={metric.label}><MetricCard {...metric}/>
        <button type="button" className="ll-redis-metric-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'}
          onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}
    </section>
    <div className="ll-redis-panels">
      <section className="ll-dash-panel" aria-label="Diagnóstico operativo">
        <div className="ll-redis-heading"><div><h2>Diagnóstico operativo</h2><p>Familias reconocidas por el mensaje nativo, no por palabras genéricas.</p></div><span>OPERACIONES</span></div>
        <ol className="ll-redis-list">{summary.topics.map(group=><li key={group.topic}>
          <div className="ll-redis-topic"><button type="button" className="ll-redis-row" disabled={!group.count}
            onClick={event=>setEditor({trigger:event.currentTarget,filters:{redisTopic:group.topic}})}>
            <span className="ll-redis-body"><span>{REDIS_TOPICS[group.topic]}</span><span className="ll-redis-track"><i style={{width:group.count/max*100+'%'}}/></span></span>
            <span className="ll-redis-amount"><strong>{nf.format(group.count)}</strong></span><span aria-hidden="true">›</span>
          </button><button type="button" className="ll-redis-warning-count" disabled={!group.warnings}
            onClick={event=>setEditor({trigger:event.currentTarget,filters:{redisTopic:group.topic,redisLevel:'WARNING'}})}>{nf.format(group.warnings)} avisos</button></div>
        </li>)}</ol>
        <p className="ll-dash-muted">Evictions y latencia de comandos requieren INFO o SLOWLOG. WARNING no equivale a ERROR.</p>
      </section>
      <section className="ll-dash-panel" aria-label="Niveles Redis">
        <div className="ll-redis-heading"><div><h2>Distribución por nivel</h2><p>Marcadores explícitos del servidor.</p></div><span>SEVERIDAD</span></div>
        <div className="ll-redis-share" aria-hidden="true">{Object.entries(summary.levels).map(([level,count])=><i key={level} className={'ll-redis-level-'+level} style={{width:(summary.events?count/summary.events*100:0)+'%'}}/>)}</div>
        <ol className="ll-redis-list">{Object.entries(summary.levels).map(([level,count])=><li key={level}>
          <button type="button" className="ll-redis-level-row" disabled={!count} onClick={event=>setEditor({trigger:event.currentTarget,filters:{redisLevel:level}})}>
            <span><i className={'ll-redis-level-'+level}/><code>{level}</code></span><strong>{nf.format(count)}</strong><span aria-hidden="true">›</span>
          </button></li>)}</ol>
        <p className="ll-dash-muted">El nivel se conserva incluso cuando el mensaje contiene la palabra «error».</p>
      </section>
      <section className="ll-dash-panel ll-redis-wide" aria-label="Memoria y clientes observados">
        <div className="ll-redis-heading"><div><h2>Memoria y clientes observados</h2><p>Muestras explícitas del servidor; no son telemetría en directo ni memoria total del equipo.</p></div><span>MUESTRAS DEBUG</span></div>
        {summary.latestMemory && summary.peakMemory ? <div className="ll-redis-memory">
          <button type="button" className="ll-redis-memory-card" onClick={event=>setEditor({trigger:event.currentTarget,filters:{redisRecord:'memory-sample'}})}>
            <small>Muestras registradas</small><strong>{nf.format(summary.memorySamples)}</strong><span>Ver todas ›</span>
          </button>
          <button type="button" className="ll-redis-memory-card" onClick={event=>setEditor({trigger:event.currentTarget,line:summary.latestMemory!.line})}>
            <small>Última muestra · PID {summary.latestMemory.pid}</small><strong>{formatFileSize(summary.latestMemory.bytes)}</strong>
            <span>{nf.format(summary.latestMemory.clients)} clientes · {nf.format(summary.latestMemory.replicas)} réplicas ›</span>
          </button>
          <button type="button" className="ll-redis-memory-card" onClick={event=>setEditor({trigger:event.currentTarget,line:summary.peakMemory!.line})}>
            <small>Máximo observado · PID {summary.peakMemory.pid}</small><strong>{formatFileSize(summary.peakMemory.bytes)}</strong><span>Línea {nf.format(summary.peakMemory.line)} ›</span>
          </button>
        </div> : <p className="ll-dash-empty">No hay muestras nativas de memoria y clientes en este archivo.</p>}
      </section>
      <RedisRanking title="Roles del servidor" role groups={summary.roles} open={setEditor}/>
      <RedisRanking title="Procesos (PID)" groups={summary.processes} omitted={summary.omittedProcesses} open={setEditor}/>
      <section className="ll-dash-panel ll-redis-wide" aria-label="Últimos eventos operativos">
        <div className="ll-redis-heading"><div><h2>Últimos eventos operativos</h2><p>Hora del servidor (sin zona horaria) · orden del archivo.</p></div><span>SECUENCIA</span></div>
        {summary.recentTopics.length?<ol className="ll-redis-list ll-redis-events">{summary.recentTopics.map(event=><li key={event.line}>
          <button type="button" className="ll-redis-event" onClick={e=>setEditor({trigger:e.currentTarget,line:event.line})}>
            <span className={'ll-redis-chip ll-redis-chip-'+event.level}>{REDIS_TOPICS[event.topic]}</span>
            <span className="ll-redis-event-message"><code>{event.message}</code><small>{dt.format(Date.parse(event.timestamp+'Z'))} · {event.pid}:{event.role} · {event.level}</small></span><strong>Línea {nf.format(event.line)} ›</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">No se reconocen eventos operativos en este archivo.</p>}
      </section>
      <section className="ll-dash-panel ll-redis-wide" aria-label="Últimos avisos">
        <div className="ll-redis-heading"><div><h2>Últimos avisos</h2><p>Todos los WARNING, incluso los no clasificados; abrir línea original.</p></div><span>ÚLTIMOS 10</span></div>
        {summary.latestWarnings.length?<ol className="ll-redis-list">{summary.latestWarnings.map(warning=><li key={warning.line}>
          <button type="button" className="ll-redis-event" onClick={event=>setEditor({trigger:event.currentTarget,line:warning.line})}>
            <span className="ll-redis-chip ll-redis-chip-WARNING">WARNING</span>
            <span className="ll-redis-event-message"><code>{warning.pid}:{warning.role} · {warning.message}</code><small>{dt.format(Date.parse(warning.timestamp+'Z'))}</small></span><strong>Línea {nf.format(warning.line)} ›</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">No aparecen avisos WARNING.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={REDIS_SERVER_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}