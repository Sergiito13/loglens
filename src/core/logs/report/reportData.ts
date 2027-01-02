import type { LogProcessingResult } from '../processing/types';
import type { ReportAnalysis } from './reportAnalysis';

export type ReportDetail = { label: string; value: string | number };
export interface ReportData {
  filename: string;
  format: string;
  analysis: ReportAnalysis;
  details: ReportDetail[];
  context: { line: number; text: string; truncated: boolean }[];
}

/** Project existing dashboard summaries into a single, renderer-independent contract. */
export function reportDetails(result: LogProcessingResult): ReportDetail[] {
  const details: ReportDetail[] = [];
  const add = (label: string, value: string | number | null | undefined) => {
    if (value !== null && value !== undefined) details.push({ label, value });
  };
  if (result.nginxRoutes?.status === 'exact') {
    const route = result.nginxRoutes.routes[0];
    if (route) add('Ruta Nginx con errores', `${route.method} ${route.path} (${route.count})`);
  }
  if (result.httpAccess?.routes.kind === 'exact') {
    add('Ruta HTTP más frecuente', result.httpAccess.routes.routes[0]?.path);
  }
  if (result.mysqlSlowQueryDashboard) {
    const summary = result.mysqlSlowQueryDashboard;
    add('Consultas lentas', summary.statements);
    add('Tiempo máximo (µs)', summary.maxUs);
    add('Línea de consulta más lenta', summary.maxLineNumber);
    if (summary.ranking[0]) {
      add('Consulta agrupada por más tiempo acumulado', summary.ranking[0].fingerprint);
      add('Tiempo acumulado (µs)', summary.ranking[0].totalUs);
      if (summary.overflowStatements || summary.ungroupableStatements) add('Ranking de consultas', 'Parcial');
    }
  }
  if (result.cloudTrail) {
    const summary = result.cloudTrail;
    add('Eventos CloudTrail', summary.events);
    add('Eventos con código de error explícito', summary.explicitErrors);
    add('Eventos sin código de error (no implica éxito)', summary.withoutErrorCode);
    add('Elementos omitidos CloudTrail', summary.invalidItems);
    if (!summary.omitted.services) add('Servicio CloudTrail más frecuente', summary.services[0]?.name);
    if (Object.values(summary.omitted).some(value => value > 0)) add('Ranking CloudTrail', 'Parcial');
    add('Contexto original', 'Omitido para evitar incluir datos de identidad, petición o respuesta.');
  }
  if (result.kubernetesEvents) {
    add('Eventos Warning (no equivalen a errores)', result.kubernetesEvents.warnings);
    add('Recurso con más eventos Warning', result.kubernetesEvents.resources[0]?.name);
  }
  if (result.cri) {
    add('Registros físicos CRI', result.cri.physical);
    add('Mensajes completos', result.cri.complete);
    add('Mensajes incompletos', result.cri.incomplete);
    add('Mensajes stderr (sin severidad inferida)', result.cri.stderr);
  }
  if (result.dockerJson) {
    add('Registros Docker JSON', result.dockerJson.records);
    add('Registros stderr (sin severidad inferida)', result.dockerJson.stderr);
  }
  if (result.elasticsearchServer) {
    const summary = result.elasticsearchServer;
    add('Eventos con tipo de excepción Elasticsearch', summary.exceptionEvents);
    add('Clúster Elasticsearch afectado', summary.groups.cluster.find(group => group.errors > 0)?.name);
    add('Nodo Elasticsearch afectado', summary.groups.node.find(group => group.errors > 0)?.name);
    const type = result.reportAnalysis?.mainError?.metadata.exceptionType;
    if (typeof type === 'string') add('Tipo de excepción Elasticsearch', type);
  }
  if (result.mongodbJson) {
    const summary = result.mongodbJson;
    add('Consultas lentas registradas por MongoDB', summary.slowQueries);
    add('Consultas con duración registrada', summary.timedSlowQueries);
    add('Consulta lenta máxima (ms)', summary.slowMaxMs);
    add('Línea de consulta lenta máxima', summary.slowest[0]?.line);
    add('Componente MongoDB afectado', summary.components.find(group => group.errors > 0)?.name);
    const context = result.reportAnalysis?.mainError?.metadata.context;
    if (typeof context === 'string') add('Contexto MongoDB', context);
  }
  if (result.dockerCompose) add('Contenedor registrado', result.dockerCompose.containers[0]?.container);
  if (result.iisW3c) add('Latencia p95 IIS (ms)', result.iisW3c.p95Ms);
  if (result.fortigateTraffic) {
    const s = result.fortigateTraffic;
    add('Registros de tráfico FortiOS (no sesiones únicas)',s.records);
    add('Denegaciones explícitas (action=deny)',s.categories.denied);
    add('Registros permitidos (accept, close, timeout)',s.categories.allowed);
    add('Bloqueos UTM explícitos (independientes de action)',s.utmBlocks);
    add('Registros con hora absoluta',s.absoluteRecords);
    add('Registros con bytes (sumas observadas, no tráfico único)',s.bytesRecords);
    for (const [k,v] of Object.entries(s.counters)) { add(k+' (suma exacta)',v.sum); add(k+' (muestras)',v.samples); }
    add('Política más frecuente',s.rankings.policy[0]?.name);
    add('Servicio más frecuente',s.rankings.service[0]?.name);
    add('Clasificación parcial: registros fuera del límite de políticas',s.omitted.policy);
  }
  if (result.bind9Query) {
    const s = result.bind9Query;
    add('Consultas DNS BIND 9', s.records);
    add('Consultas con bandera TCP', s.tcp);
    add('Consultas con Recursion Desired', s.recursionDesired);
    add('Consultas con opción ECS', s.ecs);
    add('Consultas con fecha', s.dated);
    add('Consultas con zona explícita', s.explicitZone);
    if(Object.values(s.omitted).some(n=>n>0))add('Rankings BIND 9','Parciales por cardinalidad');
    add('Alcance BIND 9','Solo consultas observadas; no se deducen respuestas, bloqueos ni ataques.');
  }
  if (result.fail2ban) {
    const s = result.fail2ban;
    add('Registros Fail2ban', s.records);
    add('Registros Found (coincidencias)', s.categories.found);
    add('Registros Ban', s.categories.ban);
    add('Registros Unban', s.categories.unban);
    add('Registros Restore Ban', s.categories.restore);
    add('Registros Reban', s.categories.reban);
    add('Registros Repeal Ban', s.categories.repeal);
    add('Otros registros', s.categories.other);
    if (Object.values(s.omitted).some(n => n > 0)) add('Rankings Fail2ban', 'Parciales por cardinalidad');
    add('Interpretación', 'Coincidencias y acciones registradas; no acreditan ataques, éxito del firewall ni bloqueos vigentes. Hora sin zona.');
  }
  if (result.openvpn) {
    const s = result.openvpn;
    add('Registros OpenVPN',s.records);
    add('Inicios de conexión del peer',s.categories.connection);
    add('Salidas de instancia',s.categories.disconnect);
    add('Registros de fallo de autenticación',s.categories.authFailure);
    add('Errores TLS',s.categories.tlsError);
    add('Errores del daemon OpenVPN',s.categories.daemonError);
    add('Registros con zona explícita',s.explicitZone);
    if(Object.values(s.omitted).some(n=>n>0))add('Rankings OpenVPN','Parciales por cardinalidad');
  }
  if (result.awsVpcFlow) {
    const s = result.awsVpcFlow;
    add('Registros AWS VPC',s.records);
    for(const category of ['ACCEPT','REJECT','NODATA','SKIPDATA'] as const) add(category,s.categories[category]);
    add('Bytes observados',s.byteRecords?s.bytes:'Sin datos');
    add('Paquetes observados',s.packetRecords?s.packets:'Sin datos');
    if(Object.values(s.omitted).some(n=>n>0))add('Rankings AWS VPC','Parciales por cardinalidad');
  }
  if (result.windowsFirewall) {
    const s = result.windowsFirewall;
    add('Registros Windows Firewall', s.records);
    add('Conexiones permitidas (ALLOW)', s.actions.allow);
    add('Paquetes descartados (DROP)', s.actions.drop);
    add('Acciones desconocidas', s.actions.unknown);
    add('Registros con campo size', s.sizeSamples);
    if (s.sizeSamples) add('Suma de size registrado (bytes; no volumen total)', s.sizeSum);
    add('Interpretación', 'Decisiones observadas; no acreditan incidentes ni ataques.');
    if (Object.values(s.omitted).some(n => n > 0)) add('Rankings Windows Firewall', 'Parciales por cardinalidad');
  }
  if (result.zeekConn) {
    const s = result.zeekConn;
    add('Conexiones Zeek registradas', s.connections);
    add('Conexiones incompletas o interrumpidas (no son alertas IDS)', s.incomplete);
    add('Sin respuesta observada', s.categories.noReply);
    add('Conexiones rechazadas', s.categories.rejected);
    add('Registros sin estado clasificable', s.categories.unknown);
    add('Bytes de payload del origen observados', s.counters.origBytes.samples ? s.counters.origBytes.sum : 'Sin datos');
    add('Bytes de payload de la respuesta observados', s.counters.respBytes.samples ? s.counters.respBytes.sum : 'Sin datos');
    add('Conexiones con duración registrada', s.durationSamples);
    add('Duración p95 estimada (s)', s.p95Seconds);
    if (Object.values(s.omitted).some(n => n > 0)) add('Rankings Zeek', 'Parciales por cardinalidad');
  }
  if (result.caddyAccess) add('Latencia p95 Caddy (ms)', result.caddyAccess.p95Ms);
  if (result.haproxyHttp) {
    const summary = result.haproxyHttp;
    add('HAProxy HTTP 4xx', summary.client4xx);
    add('HAProxy HTTP 5xx', summary.server5xx);
    add('HAProxy sin respuesta HTTP', summary.noResponse);
    add('HAProxy peticiones con cola', summary.queued);
    add('HAProxy peticiones con reintento', summary.retried);
    add('HAProxy p95 de cola Tw (ms)', summary.phases.queueMs.p95MsUpperBound);
    add('HAProxy p95 de conexión Tc (ms)', summary.phases.connectMs.p95MsUpperBound);
    add('HAProxy p95 de respuesta Tr (ms)', summary.phases.responseMs.p95MsUpperBound);
    add('HAProxy p95 activo Ta (ms)', summary.phases.activeMs.p95MsUpperBound);
    add('HAProxy tiempos activos parciales excluidos', summary.partialActive);
    add('Servidor HAProxy afectado', summary.servers.find(group => group.server5xx > 0)?.name);
    if (Object.values(summary.omitted).some(value => value > 0)) add('Ranking HAProxy', 'Parcial');
  }
  if (result.traefikAccess) add('Peticiones con reintentos', result.traefikAccess.retriedRequests);
  if (result.cloudflareHttp) add('Estados de origen no presentes', result.cloudflareHttp.originMissingStatus);
  if (result.joomla) add('Categoría Joomla', result.joomla.categories[0]?.name);
  if (result.linuxAuditd) {
    const summary = result.linuxAuditd;
    add('Registros Auditd válidos', summary.records);
    add('Eventos Auditd agrupados', summary.groupedEvents);
    add('Eventos agrupados con éxito explícito', summary.outcomes.success);
    add('Eventos agrupados con fallo explícito (no severidad)', summary.outcomes.failure);
    add('Eventos agrupados con resultado contradictorio', summary.outcomes.mixed);
    add('Eventos agrupados sin resultado explícito', summary.outcomes.unknown);
    add('Registros sin agrupar por límite', summary.ungroupedRecords);
    if (summary.ungroupedRecords > 0) add('Agrupación Auditd', 'Parcial');
    const latest = summary.latestEvents[0];
    if (latest) add('Primera línea física del evento agrupado más reciente', latest.firstLine);
  }
  if (result.modsecurity) {
    const m = result.modsecurity;
    add('Transacciones ModSecurity v3', m.transactions);
    add('Transacciones con mensajes de regla (no ataques confirmados)', m.withMessages);
    add('Mensajes de regla registrados', m.messages);
    add('Interrupciones explícitas registradas', m.interrupted);
    add('Transacciones sin dato de interrupción', m.interruptionUnknown);
    add('Transacciones sin sección de mensajes', m.messageUnknown);
    if (!m.rules.omitted) add('ID de regla más frecuente por transacción', m.rules.rows[0]?.name);
    if (m.rules.omitted) add('Ranking de reglas', 'Parcial por límite');
  }
  if (result.suricataEve) {
    const eve = result.suricataEve;
    add('Registros Suricata EVE', eve.events);
    add('Alertas EVE (no equivalen a errores o ataques confirmados)', eve.alerts);
    add('Alertas de prioridad 1', eve.priorityOne);
    add('Alertas con acción de regla blocked', eve.ruleBlocked);
    add('Alertas con veredicto explícito drop', eve.verdictDrops);
    add('Registros sin alerta', eve.nonAlerts);
    add('Registros con flow_id exacto', eve.eventsWithFlow);
    if (!eve.signatures.omitted) add('Firma literal más frecuente', eve.signatures.rows[0]?.name);
    if (eve.signatures.omitted || eve.flows.omitted || eve.sources.omitted || eve.destinations.omitted) add('Rankings de Suricata EVE', 'Parciales por límite');
  }
  if (result.rabbitmqJson) {
    const summary = result.rabbitmqJson;
    add('Errores de conexión RabbitMQ (dominio explícito)', summary.connectionErrors);
    add('Errores de canal RabbitMQ (dominio explícito)', summary.channelErrors);
    add('Dominio RabbitMQ con errores observados', summary.domains.find(group => group.errors > 0)?.name);
    const metadata = result.reportAnalysis?.mainError?.metadata;
    if (typeof metadata?.pid === 'string') add('PID Erlang', metadata.pid);
    if (typeof metadata?.domain === 'string') add('Dominio RabbitMQ', metadata.domain);
  }
  if (result.redisServer) {
    add('Avisos Redis', result.redisServer.levels.WARNING);
    add('Rol Redis con más registros', result.redisServer.roles[0]?.name);
  }
  if (result.sqlServer) add('Proceso SQL Server', result.sqlServer.processes[0]?.name);
  if (result.postfix) {
    const s = result.postfix;
    add('Registros Postfix', s.records);
    add('Registros de entrega explícita Postfix', s.deliveryRecords);
    add('Sent Postfix', s.categories.sent);
    add('Deferred Postfix', s.categories.deferred);
    add('Bounced Postfix', s.categories.bounced);
    add('Expirados Postfix', s.categories.expired);
    add('Rechazos NOQUEUE Postfix', s.categories.rejected);
    add('Avisos de rechazo Postfix', s.categories.rejectWarning);
    add('Avisos Postfix', s.categories.warning);
    add('Errores Postfix', s.categories.error);
    add('Otros registros Postfix', s.categories.other);
    add('Sin instante UTC declarado', s.undated);
    add('Interpretación Postfix', 'Registros observados; no identifican mensajes únicos, buzones leídos ni ataques. Reintentos y distintos destinatarios pueden compartir un Queue ID.');
  }
  if (result.squid) {
    const s = result.squid;
    add('Registros Squid', s.records);
    add('Bytes entregados Squid (incluye cabeceras)', s.bytes);
    add('Duración media Squid (ms enteros)', s.avgMs);
    add('Duración máxima Squid (ms)', s.maxMs);
    add('Etiqueta HIT observada', s.hits);
    add('Etiqueta MISS observada', s.misses);
    add('Etiqueta DENIED observada', s.denied);
    add('Códigos 4xx Squid', s.status4xx);
    add('Códigos 5xx Squid', s.status5xx);
    add('Sin código (000)', s.statusUnknown);
    add('Códigos no estándar 6xx', s.statusOther);
    add('Interpretación Squid', 'Registros observados al finalizar la operación; la duración no constituye latencia de origen. Etiquetas no equivalen a ataques ni sesiones únicas.');
  }
  if (result.openssh) {
    const s = result.openssh;
    add('Registros OpenSSH', s.records); add('Aceptados', s.events.accepted); add('Fallidos', s.events.failed);
    add('Usuario inválido', s.events.invalid); add('Conexión cerrada', s.events.closed);
    add('Parciales / pospuestos', s.events.partial+' / '+s.events.postponed);
    add('Marcador preauth', s.preauth); add('IPv4 / IPv6', s.v4+' / '+s.v6);
    add('Sin instante UTC declarado', s.undated);
    add('Interpretación OpenSSH', 'Observaciones registradas; no establecen ataques, sesiones únicas ni estado actual.');
  }
  if (result.ufw) {
    const summary = result.ufw;
    add('Registros de paquetes UFW', summary.records);
    add('Bloqueados UFW', summary.actions.block);
    add('Permitidos UFW', summary.actions.allow);
    add('Auditoría UFW (sin decisión inferida)', summary.actions.audit);
    add('IPv4 / IPv6 UFW', summary.v4+' / '+summary.v6);
    add('Sin instante UTC declarado', summary.undated);
    add('Interpretación UFW', 'Registros observados; no son flujos únicos, ataques ni el estado actual del firewall. La política y el nivel de logging pueden limitar los registros.');
  }
  if (result.windowsDhcpAudit) {
    const summary = result.windowsDhcpAudit;
    add('Registros de auditoría DHCP', summary.records);
    add('Registros con IPv4', summary.withIp);
    add('Registros con nombre de host', summary.withHost);
    add('Registros con MAC / identificador', summary.withMac);
    add('ID de auditoría más frecuente', summary.events.rows[0]?.name);
    add('Líneas sin interpretar', result.invalidLines);
    add('Interpretación', 'Eventos observados; no establecen duración de concesión, estado actual ni zona horaria.');
  }
  if (result.pfsenseFilterlog) {
    const summary = result.pfsenseFilterlog;
    add('Paquetes registrados pfSense', summary.records);
    add('Paquetes permitidos', summary.actions.pass);
    add('Paquetes bloqueados', summary.actions.block);
    add('Paquetes rechazados explícitamente', summary.actions.reject);
    add('Acción desconocida', summary.actions.unknown);
    add('Registros sin fecha absoluta', summary.undated);
    add('Líneas sin interpretar', result.invalidLines);
    add('Interpretación', 'Decisiones observadas; no equivalen a errores o ataques.');
  }
  if (result.syslog) add('Aplicación Syslog', result.syslog.apps[0]?.name);
  if (result.nextcloud) add('Aplicaciones Nextcloud afectadas', result.nextcloud.affectedApps);
  if (result.laravel) add('Eventos Laravel con traza', result.laravel.eventsWithTrace);
  if (result.springBoot) add('Eventos Spring Boot con traza', result.springBoot.eventsWithTrace);
  if (result.tomcatCatalina) add('Eventos Catalina con traza', result.tomcatCatalina.eventsWithTrace);
  if (result.phpError) {
    add('Eventos PHP con traza', result.phpError.eventsWithTrace);
    add('Diagnósticos Deprecated', result.phpError.deprecated);
    add('Eventos PHP sin zona resuelta', result.phpError.unresolvedTimezones);
    add('Archivo PHP afectado', result.phpError.files.find(group => group.errors > 0)?.name);
    const sourceLine = result.reportAnalysis?.mainError?.metadata.sourceLine;
    if (typeof sourceLine === 'number') add('Línea de código fuente PHP', sourceLine);
  }
  if (result.phpFpmSlow) add('Peticiones lentas PHP-FPM', result.phpFpmSlow.events);
  if (result.postgresqlDashboard) add('Sentencias con duración', result.postgresqlDashboard.timedStatements);
  if (result.aspnetCoreDashboard) add('Excepciones ASP.NET Core', result.aspnetCoreDashboard.exceptions);
  // Postfix reports expose only the explicit count summary; the error context is handled separately.
  if (result.postfix) return details;
  // Format metadata already comes from normalized parsers; only a bounded allowlist.
  const metadata = result.reportAnalysis?.mainError?.metadata ?? {};
  const labels: Record<string, string> = {
    provider: 'Proveedor', eventId: 'Event ID', code: 'Código', category: 'Categoría',
    subsystem: 'Subsistema', method: 'Método', path: 'Ruta', target: 'Destino HTTP',
    status: 'Estado HTTP', downstreamStatus: 'Estado HTTP cliente', edgeStatus: 'Estado HTTP edge',
    logger: result.tomcatCatalina ? 'Clase de origen' : 'Logger', exceptionClass: 'Clase de excepción', app: 'Aplicación',
    process: 'Proceso', service: 'Servicio', module: 'Módulo', sqlState: 'SQLSTATE',
    database: 'Base de datos', namespace: 'Namespace', resourceName: 'Recurso',
  };
  for (const [key,label] of Object.entries(labels)) {
    if (result.fail2ban && key === 'module') continue;
    if (result.squid && key === 'status') continue;
    const value = metadata[key];
    if (typeof value === 'string' || typeof value === 'number') add(label, value);
  }
  return details;
}
