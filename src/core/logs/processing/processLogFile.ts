import { OpenSshAggregator } from '../analysis/opensshSummary';
import { OPENSSH_FORMAT } from '../parsers/openssh.parser';
import { LinuxAuditdAggregator } from '../analysis/linuxAuditdSummary';
import { LINUX_AUDITD_FORMAT } from '../parsers/linuxAuditd.parser';
import { processCloudTrail } from './processCloudTrail';
import { CLOUDTRAIL_FORMAT } from '../parsers/cloudTrailSyntax';
import { PhpErrorAggregator } from '../analysis/phpErrorSummary';
import { createPhpErrorRecordReader, isPhpError, PHP_ERROR_FORMAT } from '../parsers/phpError.parser';
import { createTomcatCatalinaRecordReader, TOMCAT_CATALINA_FORMAT } from '../parsers/tomcatCatalina.parser';
import { ElasticsearchAggregator } from '../analysis/elasticsearchServerSummary';
import { ELASTICSEARCH_SERVER_FORMAT, isElasticsearchError } from '../parsers/elasticsearchServer.parser';
import { ModsecurityAggregator } from '../analysis/modsecuritySummary';
import { MODSECURITY_FORMAT } from '../parsers/modsecurity.parser';
import { SuricataEveAggregator } from '../analysis/suricataEveSummary';
import { SURICATA_EVE_FORMAT, eveTemporalGroup } from '../parsers/suricataEve.parser';
import { RabbitmqAggregator } from '../analysis/rabbitmqJsonSummary';
import { RABBITMQ_JSON_FORMAT, isRabbitmqError } from '../parsers/rabbitmqJson.parser';
import { MongodbAggregator } from '../analysis/mongodbJsonSummary';
import { MONGODB_JSON_FORMAT, isMongoError } from '../parsers/mongodbJson.parser';
import { HaproxyHttpAggregator } from '../analysis/haproxyHttpSummary';
import { HAPROXY_HTTP_FORMAT } from '../parsers/haproxyHttp.parser';
import { RedisServerAggregator } from '../analysis/redisServerSummary';
import { REDIS_SERVER_FORMAT } from '../parsers/redisServer.parser';
import { ReportAggregator } from '../report/reportAnalysis';
import { CriAggregator } from '../analysis/criSummary';
import { CRI_FORMAT } from '../parsers/cri.parser';
import { DockerJsonAggregator } from '../analysis/dockerJsonSummary';
import { DOCKER_JSON_FORMAT } from '../parsers/dockerJson.parser';
import { SqlServerAggregator } from '../analysis/sqlServerErrorSummary';
import { SQL_SERVER_FORMAT } from '../parsers/sqlServerError.parser';
import { sqlServerTextFile } from './sqlServerEncoding';
import { JoomlaAggregator } from '../analysis/joomlaSummary';
import { createJoomlaLineReader } from '../parsers/joomla.parser';
import { JOOMLA_FORMAT, isJoomlaError } from '../parsers/joomlaSyntax';
import { PostfixAggregator } from '../analysis/postfixSummary';
import { POSTFIX_FORMAT } from '../parsers/postfix.parser';
import { SquidAggregator } from '../analysis/squidSummary';
import { SQUID_FORMAT, squidSafeFields } from '../parsers/squid.parser';
import { UfwAggregator } from '../analysis/ufwSummary';
import { UFW_FORMAT } from '../parsers/ufw.parser';
import { WindowsDhcpAuditAggregator } from '../analysis/windowsDhcpAuditSummary';
import { createWindowsDhcpAuditReader, WINDOWS_DHCP_AUDIT_FORMAT } from '../parsers/windowsDhcpAudit.parser';
import { PfsenseFilterlogAggregator } from '../analysis/pfsenseFilterlogSummary';
import { PFSENSE_FILTERLOG_FORMAT } from '../parsers/pfsenseFilterlog.parser';
import { SyslogAggregator } from '../analysis/syslogSummary';
import { SYSLOG_FORMAT } from '../parsers/syslogSyntax';
import { NextcloudAggregator } from '../analysis/nextcloudSummary';
import { NEXTCLOUD_FORMAT } from '../parsers/nextcloudSyntax';
import { Bind9QueryAggregator } from '../analysis/bind9QuerySummary';
import { BIND9_QUERY_FORMAT } from '../parsers/bind9Query.parser';
import { Fail2banAggregator } from '../analysis/fail2banSummary';
import { FAIL2BAN_FORMAT } from '../parsers/fail2ban.parser';
import { OpenvpnAggregator } from '../analysis/openvpnSummary';
import { OPENVPN_FORMAT } from '../parsers/openvpn.parser';
import { AwsVpcFlowAggregator } from '../analysis/awsVpcFlowSummary';
import { VPC_FORMAT, readVpcLine } from '../parsers/awsVpcFlow.parser';
import { FortigateTrafficAggregator } from '../analysis/fortigateTrafficSummary';
import { FORTIGATE_TRAFFIC_FORMAT } from '../parsers/fortigateTraffic.parser';
import { WindowsFirewallAggregator } from '../analysis/windowsFirewallSummary';
import { createWindowsFirewallLineReader, WINDOWS_FIREWALL_FORMAT } from '../parsers/windowsFirewall.parser';
import { ZeekConnAggregator } from '../analysis/zeekConnSummary';
import { createZeekConnLineReader, ZEEK_CONN_FORMAT } from '../parsers/zeekConn.parser';
import { IisW3cAggregator } from '../analysis/iisW3cSummary';
import { createIisW3cLineReader } from '../parsers/iisW3c.parser';
import { IIS_W3C_FORMAT } from '../parsers/iisW3cSyntax';
import { CaddyAccessAggregator } from '../analysis/caddyAccessSummary';
import { CADDY_ACCESS_FORMAT } from '../parsers/caddyAccessSyntax';
import { TraefikAccessAggregator } from '../analysis/traefikAccessSummary';
import { TRAEFIK_ACCESS_FORMAT } from '../parsers/traefikAccessSyntax';
import { processKubernetesEvents } from './processKubernetesEvents';
import { processWindowsEventXml } from './processWindowsEventXml';
import { WINDOWS_EVENT_XML_FORMAT } from '../parsers/windowsEventXmlSyntax';
import { KUBERNETES_EVENTS_FORMAT } from '../parsers/kubernetesEventsSyntax';
import { PhpFpmSlowDashboardAggregator } from '../analysis/phpFpmSlowDashboardSummary';
import { ApacheErrorDashboardAggregator } from '../analysis/apacheErrorDashboardSummary';
import { AspnetCoreDashboardAggregator } from '../analysis/aspnetCoreDashboardSummary';
import { SystemdJournalDashboardAggregator } from '../analysis/systemdJournalDashboardSummary';
import { MysqlErrorDashboardAggregator } from '../analysis/mysqlErrorDashboardSummary';
import { MysqlSlowQueryDashboardAggregator } from '../analysis/mysqlSlowQueryDashboardSummary';
import { PostgresqlDashboardAggregator } from '../analysis/postgresqlDashboardSummary';
import { SpringBootDashboardAggregator } from '../analysis/springBootDashboardSummary';
import { CloudflareHttpAggregator } from '../analysis/cloudflareHttpSummary';
import { ASPNET_CORE_JSON_FORMAT } from '../parsers/aspnetCoreJson.parser';
import { SYSTEMD_JOURNAL_FORMAT } from '../parsers/systemdJournalJson.parser';
import { CLOUDFLARE_HTTP_FORMAT } from '../parsers/cloudflareHttp.parser';
import { DockerComposeAggregator } from '../analysis/dockerComposeSummary';
import { DOCKER_COMPOSE_FORMAT } from '../parsers/dockerCompose.parser';
import { PAGE_SIZE } from './tableIndex';
import { HttpAccessAggregator } from '../analysis/httpAccessSummary';
import { HTTP_ACCESS_FORMAT } from '../parsers/httpAccess.parser';
import { createLaravelRecordReader, LARAVEL_FORMAT } from '../parsers/laravel.parser';
import { createSpringBootRecordReader, SPRING_BOOT_FORMAT } from '../parsers/springBoot.parser';
import { laravelExceptionIdentity } from '../parsers/laravelException';
import { LaravelExceptionRanking } from '../analysis/laravelExceptionRanking';
import { scanLines } from './scanLines';
import { detectFileFormat } from '../detection/detectLogFormat';
import { logParsers } from '../parsers';
import { POSTGRESQL_JSON_FORMAT } from '../parsers/postgresqlJson.parser';
import { createPhpFpmSlowRecordReader } from '../parsers/phpFpmSlow.parser';
import { PHP_FPM_SLOW_FORMAT } from '../parsers/phpFpmSlowSyntax';
import { APACHE_ERROR_FORMAT } from '../parsers/apacheError.parser';
import { MYSQL_ERROR_FORMAT } from '../parsers/mysqlError.parser';
import { createMysqlSlowQueryRecordReader, MYSQL_SLOW_QUERY_FORMAT } from '../parsers/mysqlSlowQuery.parser';
import { isCatalinaOutFilename, isJsonLogFilename, isMysqlErrorLogFilename, isNdjsonLogFilename, isPhpFpmSlowLogFilename } from './logFileExtensions';
import { NginxSeverityAggregator } from '../aggregation/nginxSeverity';
import { LogTimeAggregator } from '../aggregation/LogTimeAggregator';
import { NginxRouteAggregator } from '../analysis/nginxRoutes';
import { NginxProblemAggregator } from '../analysis/nginxProblemPatterns';

import type { LogEntry, LogParseIssue } from '../parsers/types';

import type {
  LaravelProcessingSummary,
  LogProcessingProgress,
  LogProcessingResult,
  MysqlSlowQueryProcessingSummary,
  ProcessLogFileOptions,
  PhpFpmSlowProcessingSummary,
  ProcessingStage,
  SpringBootProcessingSummary,
} from './types';

/* ==========================================================
   LOGLENS — FILE PROCESSING ENGINE
   Streaming reader + full-file temporal and problem aggregation
========================================================== */

const DEFAULT_CHUNK_BYTES = 256 * 1024;

const MAX_CHUNK_BYTES = 1024 * 1024;


const DEFAULT_STORED_ENTRIES = 10_000;

const DEFAULT_STORED_ISSUES = 250;
const LINE_PREVIEW_CHARS = 4 * 1024;
const LARAVEL_TRACE_PREVIEW_CHARS = 32 * 1024;
const SPRING_BOOT_TRACE_PREVIEW_CHARS = 32 * 1024;
const LARAVEL_ISSUE_PREVIEW_CHARS = 4 * 1024;

/* ==========================================================
   OPTION VALIDATION
========================================================== */

function validateLimit(value: number, name: string, minimum: number, maximum: number): number {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(`${name} must be an integer between ${minimum} and ${maximum}`);
  }

  return value;
}

/* ==========================================================
   CANCELLATION
========================================================== */

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Log processing cancelled', 'AbortError');
  }
}

/* ==========================================================
   MAIN PROCESSING FUNCTION
========================================================== */

/**
 * Process the entire file without loading it as one huge string.
 *
 * Full-file counters, problem patterns and temporal buckets are calculated
 * before applying the bounded retention limit used by the explorer.
 */
export async function processLogFile(
  file: Blob,
  options: ProcessLogFileOptions = {},
  onValidLine?: (line: number, byte: number, format?: string) => void,
): Promise<LogProcessingResult> {
  /* ========================================================
     1. CONFIGURATION
  ======================================================== */

  const chunkSize = validateLimit(
    options.chunkSizeBytes ?? DEFAULT_CHUNK_BYTES,
    'chunkSizeBytes',
    1,
    MAX_CHUNK_BYTES,
  );

  const maxEntries = validateLimit(
    options.maxStoredEntries ?? DEFAULT_STORED_ENTRIES,
    'maxStoredEntries',
    0,
    Number.MAX_SAFE_INTEGER,
  );

  const maxIssues = validateLimit(
    options.maxStoredIssues ?? DEFAULT_STORED_ISSUES,
    'maxStoredIssues',
    0,
    Number.MAX_SAFE_INTEGER,
  );

  /* ========================================================
     2. PROCESSING STATE
  ======================================================== */

  let totalNonEmptyLines = 0;

  let parsedLines = 0;

  let invalidLines = 0;

  let bytesRead = 0;

  const entries: LogEntry[] = [];

  const issues: LogParseIssue[] = [];

  const levelCounts: Record<string, number> = Object.create(null);

  /* ========================================================
     AGGREGATIONS
  ======================================================== */

  const reportAggregator = new ReportAggregator();
  const timeAggregator = new LogTimeAggregator();
  const problemAggregator = new NginxProblemAggregator();
  const routeAggregator = new NginxRouteAggregator();
  const severityAggregator = new NginxSeverityAggregator();

  /* ========================================================
     3. PROGRESS REPORTING
  ======================================================== */

  const report = (stage: ProcessingStage): void => {
    const progress: LogProcessingProgress = {
      stage,

      bytesRead,

      totalBytes: file.size,

      percent: file.size === 0 ? 0 : Math.round((bytesRead / file.size) * 100),

      processedLines: totalNonEmptyLines,

      parsedLines,

      invalidLines,
    };

    options.onProgress?.(progress);
  };

  /* ========================================================
     4. FORMAT DETECTION
  ======================================================== */

  checkAborted(options.signal);

  report('detecting');

  const detection = await detectFileFormat(file);
  if (detection.format === SQL_SERVER_FORMAT) file = await sqlServerTextFile(file, options.signal);

  checkAborted(options.signal);

  if ('name' in file && typeof file.name === 'string' && file.name.toLowerCase().endsWith('.php') && detection.format !== JOOMLA_FORMAT) {
    throw new Error('Para importar un .php, usa únicamente un registro nativo de Joomla.');
  }
  if (detection.format === WINDOWS_EVENT_XML_FORMAT) return processWindowsEventXml(file, detection, options, maxEntries, maxIssues);
  if ('name' in file && typeof file.name === 'string' && file.name.toLowerCase().endsWith('.xml')) throw new Error('Se esperaba una exportación XML de Windows Event Log.');
  if (detection.format === CLOUDTRAIL_FORMAT) {
    if ('name' in file && typeof file.name === 'string' && isNdjsonLogFilename(file.name)) {
      throw new Error('CloudTrail es un documento JSON, no un registro NDJSON.');
    }
    return processCloudTrail(file, detection, options, maxEntries, maxIssues);
  }
  if (detection.format === KUBERNETES_EVENTS_FORMAT) {
    return processKubernetesEvents(file, detection, options, maxEntries, maxIssues);
  }
  const isPhpErrorLog = detection.format === PHP_ERROR_FORMAT;
  const isPhpFpmSlow = detection.format === PHP_FPM_SLOW_FORMAT;
  if ('name' in file && typeof file.name === 'string' && isPhpFpmSlowLogFilename(file.name) && !isPhpFpmSlow) {
    throw new Error('Para importar un .slow o .slowlog, usa el registro nativo de PHP-FPM para peticiones lentas.');
  }
  const isMysqlSlowQuery = detection.format === MYSQL_SLOW_QUERY_FORMAT;

  const isLaravel = detection.format === LARAVEL_FORMAT;
  const isSpringBoot = detection.format === SPRING_BOOT_FORMAT;
  const isTomcat = detection.format === TOMCAT_CATALINA_FORMAT;
  const isJavaTrace = isSpringBoot || isTomcat;
  if ('name' in file && typeof file.name === 'string' && isCatalinaOutFilename(file.name) && !isTomcat) {
    throw new Error('Para importar catalina.out, usa una copia con registros nativos de Tomcat JULI.');
  }
  const isSyslog = detection.format === SYSLOG_FORMAT;
  const isNextcloud = detection.format === NEXTCLOUD_FORMAT;
  const isRabbitmq = detection.format === RABBITMQ_JSON_FORMAT;
  const isZeekConn = detection.format === ZEEK_CONN_FORMAT;
  const isModsecurity = detection.format === MODSECURITY_FORMAT;
  const isSuricata = detection.format === SURICATA_EVE_FORMAT;
  const isPostgresql = detection.format === POSTGRESQL_JSON_FORMAT;
  const isAspnetCore = detection.format === ASPNET_CORE_JSON_FORMAT;
  const isCaddyAccess = detection.format === CADDY_ACCESS_FORMAT;
  const isTraefikAccess = detection.format === TRAEFIK_ACCESS_FORMAT;
  const isSystemdJournal = detection.format === SYSTEMD_JOURNAL_FORMAT;
  if ('name' in file && typeof file.name === 'string' && isNdjsonLogFilename(file.name) && !isZeekConn && !isNextcloud && !isAspnetCore && !isSystemdJournal && !isTraefikAccess && !isCaddyAccess && detection.format !== DOCKER_JSON_FORMAT && detection.format !== MONGODB_JSON_FORMAT && detection.format !== ELASTICSEARCH_SERVER_FORMAT && !isRabbitmq && !isSuricata && !isModsecurity) {
    throw new Error('Para importar un .jsonl o .ndjson, usa el JSON nativo de Nextcloud, ASP.NET Core, systemd Journal, Traefik Access Log, Caddy Access Log, Docker JSON File, MongoDB, Elasticsearch Server, RabbitMQ, Zeek Conn, ModSecurity v3 o Suricata EVE: un evento por línea.');
  }
  if ('name' in file && typeof file.name === 'string' && isJsonLogFilename(file.name) && !isZeekConn && !isPostgresql && detection.format !== DOCKER_JSON_FORMAT && detection.format !== MONGODB_JSON_FORMAT && detection.format !== ELASTICSEARCH_SERVER_FORMAT && !isRabbitmq && !isSuricata && !isModsecurity) {
    throw new Error('Para importar un .json, usa el jsonlog nativo de PostgreSQL, Docker JSON File, MongoDB, Elasticsearch Server, RabbitMQ, Zeek Conn, ModSecurity v3, Suricata EVE o una exportación JSON de Kubernetes Events.');
  }
  const isApache = detection.format === APACHE_ERROR_FORMAT;
  const isMysql = detection.format === MYSQL_ERROR_FORMAT;
  if ('name' in file && typeof file.name === 'string' && isMysqlErrorLogFilename(file.name) && !isMysql) {
    throw new Error('El archivo .err debe contener un log de errores de MySQL en texto.');
  }
  if (detection.format === 'unknown') {
    throw new Error('LogLens no reconoce el formato de este archivo.');
  }

  /* ========================================================
     5. FIND REGISTERED PARSER
  ======================================================== */

  const parser = logParsers.find((candidate) => candidate.format === detection.format);

  if (!parser) {
    throw new Error(`No hay un parser registrado para el formato: ${detection.format}`);
  }

  /* ========================================================
     6. PROCESS A SINGLE LINE
  ======================================================== */

  const access = detection.format === HTTP_ACCESS_FORMAT ? new HttpAccessAggregator() : undefined;

  const compose = detection.format === DOCKER_COMPOSE_FORMAT ? new DockerComposeAggregator() : undefined;

  const cloudflare = detection.format === CLOUDFLARE_HTTP_FORMAT ? new CloudflareHttpAggregator() : undefined;
  const apacheDashboard = isApache ? new ApacheErrorDashboardAggregator() : undefined;
  const postgresDashboard = isPostgresql ? new PostgresqlDashboardAggregator() : undefined;
  const mysqlDashboard = isMysql ? new MysqlErrorDashboardAggregator() : undefined;
  const aspnetDashboard = isAspnetCore ? new AspnetCoreDashboardAggregator() : undefined;
  const journalDashboard = isSystemdJournal ? new SystemdJournalDashboardAggregator() : undefined;
  const cri = detection.format === CRI_FORMAT ? new CriAggregator() : undefined;
  const dockerJson = detection.format === DOCKER_JSON_FORMAT ? new DockerJsonAggregator() : undefined;
  const elasticsearch = detection.format === ELASTICSEARCH_SERVER_FORMAT ? new ElasticsearchAggregator() : undefined;
  const linuxAuditd = detection.format === LINUX_AUDITD_FORMAT ? new LinuxAuditdAggregator() : undefined;
  const rabbitmq = isRabbitmq ? new RabbitmqAggregator() : undefined;
  const modsecurity = isModsecurity ? new ModsecurityAggregator() : undefined;
  const suricataEve = isSuricata ? new SuricataEveAggregator() : undefined;
  const mongodb = detection.format === MONGODB_JSON_FORMAT ? new MongodbAggregator() : undefined;
  const sqlServer = detection.format === SQL_SERVER_FORMAT ? new SqlServerAggregator() : undefined;
  const redisServer = detection.format === REDIS_SERVER_FORMAT ? new RedisServerAggregator() : undefined;
  const haproxyHttp = detection.format === HAPROXY_HTTP_FORMAT ? new HaproxyHttpAggregator() : undefined;
  const joomla = detection.format === JOOMLA_FORMAT ? new JoomlaAggregator() : undefined;
  const readJoomlaLine = joomla ? createJoomlaLineReader() : undefined;
  const iisW3c = detection.format === IIS_W3C_FORMAT ? new IisW3cAggregator() : undefined;
  const readIisLine = iisW3c ? createIisW3cLineReader() : undefined;
  const bind9Query = detection.format === BIND9_QUERY_FORMAT ? new Bind9QueryAggregator() : undefined;
  const fail2ban = detection.format === FAIL2BAN_FORMAT ? new Fail2banAggregator() : undefined;
  const openvpn = detection.format === OPENVPN_FORMAT ? new OpenvpnAggregator() : undefined;
  const awsVpcFlow = detection.format === VPC_FORMAT ? new AwsVpcFlowAggregator() : undefined;
  const fortigate = detection.format === FORTIGATE_TRAFFIC_FORMAT ? new FortigateTrafficAggregator() : undefined;
  const zeekConn = isZeekConn ? new ZeekConnAggregator() : undefined;
  const windowsFirewall = detection.format === WINDOWS_FIREWALL_FORMAT ? new WindowsFirewallAggregator() : undefined;
  const readWindowsFirewallLine = windowsFirewall ? createWindowsFirewallLineReader() : undefined;
  const readZeekLine = zeekConn ? createZeekConnLineReader() : undefined;
  const caddyAccess = isCaddyAccess ? new CaddyAccessAggregator() : undefined;
  const traefikAccess = isTraefikAccess ? new TraefikAccessAggregator() : undefined;
  const windowsDhcpAudit = detection.format === WINDOWS_DHCP_AUDIT_FORMAT ? new WindowsDhcpAuditAggregator() : undefined;
  const readDhcpLine = windowsDhcpAudit ? createWindowsDhcpAuditReader() : undefined;
  const postfix = detection.format === POSTFIX_FORMAT ? new PostfixAggregator() : undefined;
  const squid = detection.format === SQUID_FORMAT ? new SquidAggregator() : undefined;
  const ufw = detection.format === UFW_FORMAT ? new UfwAggregator() : undefined;
  const openssh = detection.format === OPENSSH_FORMAT ? new OpenSshAggregator() : undefined;
  const pfsense = detection.format === PFSENSE_FILTERLOG_FORMAT ? new PfsenseFilterlogAggregator() : undefined;
  const syslog = isSyslog ? new SyslogAggregator() : undefined;
  const nextcloud = isNextcloud ? new NextcloudAggregator() : undefined;
  const boundLinePreview = Boolean(bind9Query || awsVpcFlow || linuxAuditd || haproxyHttp || elasticsearch || rabbitmq || modsecurity || suricataEve || redisServer || mongodb || cri || dockerJson || sqlServer || joomla || syslog || pfsense || postfix || ufw || squid || openssh || windowsDhcpAudit || nextcloud || iisW3c || windowsFirewall || zeekConn || openvpn || fail2ban || fortigate || compose || cloudflare || traefikAccess || caddyAccess || isPostgresql || isMysql || isAspnetCore || isSystemdJournal || isApache);

  // These formats only need a bounded preview in the processing result.
  const retainedEntriesLimit = access || isLaravel || isJavaTrace || isMysqlSlowQuery || isPhpFpmSlow || isPhpErrorLog || boundLinePreview ? Math.min(PAGE_SIZE, maxEntries) : maxEntries;
  const laravel: LaravelProcessingSummary | undefined = isLaravel ? {
    events: 0, eventsWithTrace: 0, eventsWithExceptionClass: 0, truncatedTraceEvents: 0,
  } : undefined;
  const exceptionRanking = isLaravel ? new LaravelExceptionRanking() : undefined;
  const laravelReader = laravel && exceptionRanking && createLaravelRecordReader({
    maxTraceChars: LARAVEL_TRACE_PREVIEW_CHARS,
    onRecord({ entry, byte, nonEmptyLines }) {
      reportAggregator.add(entry);
      parsedLines += nonEmptyLines;
      laravel.events++;
      // The parser validates a zone-less timestamp. Use a numeric wall clock, not the browser timezone.
      const level = entry.level;
      const category = level === 'ERROR' ? 'error' : level === 'WARNING' ? 'warn'
        : level === 'CRITICAL' || level === 'ALERT' || level === 'EMERGENCY' ? 'critical' : 'other';
      if (entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp + 'Z'), category);
      if (nonEmptyLines > 1) laravel.eventsWithTrace++;
      const exception = laravelExceptionIdentity(entry);
      if (exception) {
        laravel.eventsWithExceptionClass++;
        exceptionRanking.add(exception, entry.level, entry.metadata.trace);
      }
      if (entry.metadata.traceTruncated) laravel.truncatedTraceEvents++;
      levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
      onValidLine?.(entry.lineNumber, byte);
      if (entries.length < retainedEntriesLimit) entries.push(entry);
    },
    onIssue(issue) {
      invalidLines++;
      if (issues.length < maxIssues) {
        issues.push({ ...issue, raw: issue.raw.slice(0, LARAVEL_ISSUE_PREVIEW_CHARS) });
      }
    },
  });

  const javaSummary: SpringBootProcessingSummary | undefined = isJavaTrace ? {
    events: 0, eventsWithTrace: 0, eventsWithExceptionClass: 0, truncatedTraceEvents: 0,
  } : undefined;
  const javaDashboard = isJavaTrace ? new SpringBootDashboardAggregator(isTomcat ? 'SEVERE' : 'ERROR', isTomcat ? 'WARNING' : 'WARN') : undefined;
  const javaReader = javaSummary && (isTomcat ? createTomcatCatalinaRecordReader : createSpringBootRecordReader)({
    maxTraceChars: SPRING_BOOT_TRACE_PREVIEW_CHARS,
    onRecord({ entry, byte, nonEmptyLines }) {
      reportAggregator.add(entry);
      parsedLines += nonEmptyLines;
      javaSummary.events++;
      javaDashboard?.add(entry);
      if (nonEmptyLines > 1) javaSummary.eventsWithTrace++;
      if (entry.metadata.exceptionClass) javaSummary.eventsWithExceptionClass++;
      if (entry.metadata.traceTruncated) javaSummary.truncatedTraceEvents++;
      levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
      onValidLine?.(entry.lineNumber, byte);
      if (entries.length < retainedEntriesLimit) {
        entries.push(entry.raw.length > LINE_PREVIEW_CHARS ? {
          ...entry,
          raw: entry.raw.slice(0, LINE_PREVIEW_CHARS),
          message: entry.message.slice(0, LINE_PREVIEW_CHARS),
          metadata: {
            ...Object.fromEntries(Object.entries(entry.metadata).map(([key, value]) => [
              key, key !== 'trace' && typeof value === 'string' ? value.slice(0, LINE_PREVIEW_CHARS) : value,
            ])),
            previewTruncated: true,
          },
        } : entry);
      }
    },
    onIssue(issue) {
      invalidLines++;
      if (issues.length < maxIssues) issues.push({ ...issue, raw: issue.raw.slice(0, LINE_PREVIEW_CHARS) });
    },
  });

  const mysqlSlowDashboard = isMysqlSlowQuery ? new MysqlSlowQueryDashboardAggregator() : undefined;
  const mysqlSlowQuery: MysqlSlowQueryProcessingSummary | undefined = isMysqlSlowQuery ? {
    events: 0, statements: 0, administrativeCommands: 0, bannerLines: 0,
  } : undefined;
  const mysqlSlowReader = mysqlSlowQuery && createMysqlSlowQueryRecordReader({
    maxPreviewChars: LINE_PREVIEW_CHARS,
    maxIssueChars: LINE_PREVIEW_CHARS,
    remainingIssues: () => maxIssues - issues.length,
    onRecord({ entry, byte, nonEmptyLines }) {
      reportAggregator.add(entry);
      parsedLines += nonEmptyLines;
      mysqlSlowQuery.events++;
      mysqlSlowDashboard?.add(entry);
      if (entry.metadata.statementKind === 'administrator-command') mysqlSlowQuery.administrativeCommands++;
      else mysqlSlowQuery.statements++;
      levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
      onValidLine?.(entry.lineNumber, byte, entry.format);
      if (entries.length < retainedEntriesLimit) entries.push(entry);
    },
    onInvalid(nonEmptyLines, sample) {
      invalidLines += nonEmptyLines;
      for (const issue of sample) issues.push(issue);
    },
    onBanner() {
      mysqlSlowQuery.bannerLines += 3;
    },
  });

  const phpFpmDashboard = isPhpFpmSlow ? new PhpFpmSlowDashboardAggregator() : undefined;
  const phpFpmSlow: PhpFpmSlowProcessingSummary | undefined = isPhpFpmSlow ? {
    events: 0, dumpFailures: 0, frames: 0,
  } : undefined;
  const phpFpmReader = phpFpmSlow && createPhpFpmSlowRecordReader({
    maxPreviewChars: 8192,
    onRecord({ entry, byte, nonEmptyLines }) {
      reportAggregator.add(entry);
      parsedLines += nonEmptyLines;
      phpFpmSlow.events++;
      phpFpmDashboard?.add(entry);
      if (entry.metadata.dumpFailed) phpFpmSlow.dumpFailures++;
      phpFpmSlow.frames += Number(entry.metadata.frames);
      levelCounts.slow = phpFpmSlow.events;
      onValidLine?.(entry.lineNumber, byte, entry.format);
      if (entries.length < retainedEntriesLimit) entries.push(entry);
    },
    onIssue(issue) {
      invalidLines++;
      if (issues.length < maxIssues) issues.push({ ...issue, raw: issue.raw.slice(0, LINE_PREVIEW_CHARS) });
    },
  });

  const phpErrorDashboard = isPhpErrorLog ? new PhpErrorAggregator() : undefined;
  const phpErrorReader = phpErrorDashboard && createPhpErrorRecordReader({
    onRecord({ entry, byte, nonEmptyLines }) {
      reportAggregator.add(entry);
      parsedLines += nonEmptyLines;
      phpErrorDashboard.add(entry, nonEmptyLines);
      levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
      if (entry.timestamp?.endsWith('Z')) timeAggregator.addTime(Date.parse(entry.timestamp),
        isPhpError(entry.level) ? 'error' : entry.level === 'Warning' ? 'warn' : 'other');
      onValidLine?.(entry.lineNumber, byte, entry.format);
      if (entries.length < retainedEntriesLimit) entries.push(entry.raw.length > LINE_PREVIEW_CHARS ? {
        ...entry, raw: entry.raw.slice(0, LINE_PREVIEW_CHARS), message: entry.message.slice(0, LINE_PREVIEW_CHARS),
        metadata: { ...entry.metadata, previewTruncated: true },
      } : entry);
    },
    onIssue(issue) {
      invalidLines++;
      if (issues.length < maxIssues) issues.push({ ...issue, raw: issue.raw.slice(0, LINE_PREVIEW_CHARS) });
    },
  });

  const handleLine = (raw: string, lineNumber: number, byte: number): void => {
    reportAggregator.observeLine(lineNumber);
    if (phpErrorReader) {
      if (phpErrorReader.push(raw, lineNumber, byte)) totalNonEmptyLines++;
      return;
    }
    if (phpFpmReader) {
      if (raw.trim()) totalNonEmptyLines++;
      phpFpmReader.push(raw, lineNumber, byte);
      return;
    }
    if (mysqlSlowReader) {
      if (raw.trim()) totalNonEmptyLines++;
      mysqlSlowReader.push(raw, lineNumber, byte);
      return;
    }
    if (javaReader) {
      if (javaReader.push(raw, lineNumber, byte)) totalNonEmptyLines++;
      return;
    }
    if (laravelReader) {
      if (raw.trim()) totalNonEmptyLines++;
      laravelReader.push(raw, lineNumber, byte);
      return;
    }

    if (!raw.trim()) {
      cri?.breakSequence();
      return;
    }

    const headerLine = readDhcpLine?.(raw,lineNumber) ?? readJoomlaLine?.(raw, lineNumber) ?? readIisLine?.(raw, lineNumber) ?? readZeekLine?.(raw, lineNumber) ?? readWindowsFirewallLine?.(raw, lineNumber) ?? (awsVpcFlow ? readVpcLine(raw,lineNumber) : undefined);
    if (headerLine?.kind === 'ignored') return;

    totalNonEmptyLines++;

    const entry = headerLine ? headerLine.kind === 'entry' ? headerLine.entry : null : parser.parseLine(raw, lineNumber);

    if (entry) {
      // Squid reports retain only the closed aggregate projection, never URI or context.
      reportAggregator.add(squid ? {...entry, raw:'', metadata:squidSafeFields(entry)} : entry);
      parsedLines++;
      if (isApache || access) onValidLine?.(lineNumber, byte, entry.format);
      else onValidLine?.(lineNumber, byte);

      /* ====================================================
         SEVERITY COUNTERS
      ==================================================== */

      apacheDashboard?.add(entry);
      compose?.add(entry);
      cloudflare?.add(entry);
      caddyAccess?.add(entry);
      iisW3c?.add(entry);
      awsVpcFlow?.add(entry);
      zeekConn?.add(entry);
      windowsFirewall?.add(entry);
      bind9Query?.add(entry);
      openvpn?.add(entry);
      fail2ban?.add(entry);
      fortigate?.add(entry);
      joomla?.add(entry);
      sqlServer?.add(entry);
      rabbitmq?.add(entry);
      suricataEve?.add(entry);
      modsecurity?.add(entry);
      linuxAuditd?.add(entry);
      redisServer?.add(entry);
      haproxyHttp?.add(entry);
      dockerJson?.add(entry);
      mongodb?.add(entry);
      elasticsearch?.add(entry);
      cri?.add(entry);
      nextcloud?.add(entry);
      syslog?.add(entry);
      postfix?.add(entry);
      ufw?.add(entry);
      squid?.add(entry);
      openssh?.add(entry);
      pfsense?.add(entry);
      windowsDhcpAudit?.add(entry);
      traefikAccess?.add(entry);
      postgresDashboard?.add(entry);
      mysqlDashboard?.add(entry);
      aspnetDashboard?.add(entry);
      journalDashboard?.add(entry);
      if (access) access.add(entry);
      else levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;

      /* ====================================================
         TEMPORAL AGGREGATION
      ==================================================== */

      if (access) {
        const status = entry.metadata.status;
        const timestamp = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
        if (typeof status === 'number') {
          timeAggregator.addTime(timestamp, status >= 500 ? 'error' : status >= 400 ? 'warn' : status >= 300 ? 'critical' : 'other');
        }
      }
      if (iisW3c && typeof entry.metadata.status === 'number') {
        const status = entry.metadata.status;
        const time = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
        timeAggregator.addTime(time, status >= 500 ? 'error' : status >= 400 ? 'warn' : status >= 300 ? 'critical' : 'other');
      }
      if (elasticsearch && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp), isElasticsearchError(entry.level) ? 'error' : entry.level === 'WARN' ? 'warn' : 'other');
      if (linuxAuditd && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp), 'other');
      if (modsecurity && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp+'Z'), Number(entry.metadata.messageCount)>0?'warn':'other');
      if (suricataEve && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp), eveTemporalGroup(entry));
      if (rabbitmq && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp), isRabbitmqError(entry.level) ? 'error' : entry.level === 'WARNING' ? 'warn' : 'other');
      if (mongodb && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp), isMongoError(entry.level) ? 'error' : entry.level === 'WARNING' ? 'warn' : 'other');
      if (joomla && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp), isJoomlaError(entry.level) ? 'error' : entry.level === 'WARNING' ? 'warn' : 'other');
      if (nextcloud && entry.timestamp) {
        const severity = entry.level === 'ERROR' || entry.level === 'FATAL'
          ? 'error' : entry.level === 'WARNING' ? 'warn' : 'other';
        timeAggregator.addTime(Date.parse(entry.timestamp), severity);
      }
      if (syslog && entry.timestamp) {
        const severity = entry.metadata.severity;
        timeAggregator.addTime(Date.parse(entry.timestamp), typeof severity === 'number' && severity <= 3
          ? 'error' : severity === 4 ? 'warn' : 'other');
      }
      if (sqlServer && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp + 'Z'), entry.level === 'ERROR' ? 'error' : 'other');
      if (redisServer && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp + 'Z'), entry.level === 'WARNING' ? 'warn' : 'other');
      if (haproxyHttp && entry.timestamp) timeAggregator.addTime(Date.parse(entry.timestamp + 'Z'), Number(entry.metadata.status) >= 500 ? 'error' : Number(entry.metadata.status) >= 400 ? 'warn' : 'other');
      if (!bind9Query && !linuxAuditd && !haproxyHttp && !elasticsearch && !rabbitmq && !modsecurity && !suricataEve && !redisServer && !mongodb && !cri && !dockerJson && !sqlServer && !joomla && !isSyslog && !pfsense && !postfix && !ufw && !squid && !openssh && !windowsDhcpAudit && !isNextcloud && !access && !iisW3c && !awsVpcFlow && !windowsFirewall && !zeekConn && !openvpn && !fail2ban && !fortigate && !compose && !cloudflare && !traefikAccess && !caddyAccess && !isPostgresql && !isMysql && !isAspnetCore && !isSystemdJournal && !isApache) timeAggregator.add(entry);

      /* ====================================================
         NGINX PROBLEM MATCHING — ALL PARSED ENTRIES
      ==================================================== */

      if (detection.format === 'nginx-error') {
        problemAggregator.add(entry);
        routeAggregator.add(entry);
        severityAggregator.add(entry);
      }

      /* ====================================================
         RETAIN ENTRIES
      ==================================================== */

      if (entries.length < retainedEntriesLimit) {
        entries.push(isModsecurity ? {
          ...entry,
          raw: '[Contenido original disponible en el editor]',
          metadata: {
            ...entry.metadata,
            ...(typeof entry.metadata.ruleIds === 'string' && entry.metadata.ruleIds.length > LINE_PREVIEW_CHARS
              ? { ruleIds: entry.metadata.ruleIds.slice(0, LINE_PREVIEW_CHARS), previewTruncated: true } : {}),
          },
        } : boundLinePreview && entry.raw.length > LINE_PREVIEW_CHARS ? {
          ...entry,
          message: entry.message.slice(0, LINE_PREVIEW_CHARS),
          raw: entry.raw.slice(0, LINE_PREVIEW_CHARS),
          metadata: {
            ...Object.fromEntries(Object.entries(entry.metadata).map(([key, value]) => [
              key, typeof value === 'string' ? value.slice(0, LINE_PREVIEW_CHARS) : value,
            ])),
            previewTruncated: true,
          },
        } : entry);
      }
    } else {
      cri?.breakSequence();
      invalidLines++;

      if (issues.length < maxIssues) {
        issues.push({
          lineNumber,

          raw: isModsecurity ? '[Línea no interpretada disponible en el editor]' : boundLinePreview ? raw.slice(0, LINE_PREVIEW_CHARS) : raw,

          reason: headerLine?.kind === 'issue' ? headerLine.issue.reason : 'Unrecognized or invalid log entry',
        });
      }
    }
  };

  /* ========================================================
     7. HANDLE TEXT AND LINE BOUNDARIES
  ======================================================== */

  report('parsing');
  await scanLines(file, handleLine, {
    chunkSize, signal: options.signal,
    progress(end) { bytesRead = end; report('parsing'); },
  });
  checkAborted(options.signal);
  laravelReader?.finish();
  javaReader?.finish();
  mysqlSlowReader?.finish();
  phpFpmReader?.finish();
  phpErrorReader?.finish();
  report('completed');

  /* ========================================================
     10. RETURN FINAL RESULT
  ======================================================== */

  return {
    reportAnalysis: reportAggregator.result(),
    detection,

    format: detection.format,

    entries,

    issues,

    totalNonEmptyLines,

    parsedLines,

    invalidLines,

    levelCounts,

    temporal: bind9Query || awsVpcFlow || openvpn || fail2ban || fortigate || pfsense || postfix || ufw || squid || openssh || windowsDhcpAudit || windowsFirewall || zeekConn || cri || dockerJson || isJavaTrace || compose || cloudflare || traefikAccess || caddyAccess || isPostgresql || isMysql || isAspnetCore || isSystemdJournal || isMysqlSlowQuery || isPhpFpmSlow || isApache ? undefined : timeAggregator.result(),

    nginxProblems: detection.format === 'nginx-error' ? problemAggregator.result() : undefined,

    nginxRoutes: detection.format === 'nginx-error' ? routeAggregator.result() : undefined,
    nginxSeverity: severityAggregator.result(),
    ...(apacheDashboard ? { apacheErrorDashboard: apacheDashboard.result() } : {}),
    ...(access ? { httpAccess: access.result() } : {}),
    ...(compose ? { dockerCompose: compose.result() } : {}),
    ...(iisW3c ? { iisW3c: iisW3c.result() } : {}),
    ...(awsVpcFlow ? { awsVpcFlow: awsVpcFlow.result() } : {}),
    ...(fortigate ? { fortigateTraffic: fortigate.result() } : {}),
    ...(zeekConn ? { zeekConn: zeekConn.result() } : {}),
    ...(windowsFirewall ? { windowsFirewall: windowsFirewall.result() } : {}),
    ...(bind9Query ? { bind9Query: bind9Query.result() } : {}),
    ...(openvpn ? { openvpn: openvpn.result() } : {}),
    ...(fail2ban ? { fail2ban: fail2ban.result() } : {}),
    ...(joomla ? { joomla: joomla.result() } : {}),
    ...(sqlServer ? { sqlServer: sqlServer.result() } : {}),
    ...(rabbitmq ? { rabbitmqJson: rabbitmq.result() } : {}),
    ...(modsecurity ? { modsecurity: modsecurity.result() } : {}),
    ...(suricataEve ? { suricataEve: suricataEve.result() } : {}),
    ...(linuxAuditd ? { linuxAuditd: linuxAuditd.result() } : {}),
    ...(redisServer ? { redisServer: redisServer.result() } : {}),
    ...(haproxyHttp ? { haproxyHttp: haproxyHttp.result() } : {}),
    ...(dockerJson ? { dockerJson: dockerJson.result() } : {}),
    ...(mongodb ? { mongodbJson: mongodb.result() } : {}),
    ...(elasticsearch ? { elasticsearchServer: elasticsearch.result() } : {}),
    ...(cri ? { cri: cri.result() } : {}),
    ...(nextcloud ? { nextcloud: nextcloud.result() } : {}),
    ...(syslog ? { syslog: syslog.result() } : {}),
    ...(windowsDhcpAudit ? { windowsDhcpAudit: windowsDhcpAudit.result() } : {}),
    ...(postfix ? { postfix: postfix.result() } : {}),
    ...(ufw ? { ufw: ufw.result() } : {}),
    ...(squid ? { squid: squid.result() } : {}),
    ...(openssh ? { openssh: openssh.result() } : {}),
    ...(pfsense ? { pfsenseFilterlog: pfsense.result() } : {}),
    ...(caddyAccess ? { caddyAccess: caddyAccess.result() } : {}),
    ...(traefikAccess ? { traefikAccess: traefikAccess.result() } : {}),
    ...(cloudflare ? { cloudflareHttp: cloudflare.result() } : {}),
    ...(laravel && exceptionRanking ? { laravel: { ...laravel, exceptionRanking: exceptionRanking.result() } } : {}),
    ...(javaSummary && javaDashboard ? { [isTomcat ? 'tomcatCatalina' : 'springBoot']: { ...javaSummary, dashboard: javaDashboard.result() } } : {}),
    ...(postgresDashboard ? { postgresqlDashboard: postgresDashboard.result() } : {}),
    ...(mysqlDashboard ? { mysqlErrorDashboard: mysqlDashboard.result() } : {}),
    ...(aspnetDashboard ? { aspnetCoreDashboard: aspnetDashboard.result() } : {}),
    ...(journalDashboard ? { systemdJournalDashboard: journalDashboard.result() } : {}),
    ...(mysqlSlowQuery && mysqlSlowDashboard ? { mysqlSlowQuery, mysqlSlowQueryDashboard: mysqlSlowDashboard.result() } : {}),
    ...(phpFpmSlow && phpFpmDashboard ? { phpFpmSlow, phpFpmSlowDashboard: phpFpmDashboard.result() } : {}),
    ...(phpErrorDashboard ? { phpError: phpErrorDashboard.result() } : {}),
    truncatedEntries: entries.length < (phpErrorDashboard?.events ?? laravel?.events ?? javaSummary?.events ?? mysqlSlowQuery?.events ?? phpFpmSlow?.events ?? parsedLines),

    truncatedIssues: issues.length < invalidLines,
  };
}
