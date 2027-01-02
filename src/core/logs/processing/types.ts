import type { OpenSshSummary } from '../analysis/opensshSummary';
import type { AuditSummary } from '../analysis/linuxAuditdSummary';
import type { CloudTrailSummary } from '../analysis/cloudTrailSummary';
import type { PhpErrorSummary } from '../analysis/phpErrorSummary';
import type { ElasticsearchSummary } from '../analysis/elasticsearchServerSummary';
import type { ModsecuritySummary } from '../analysis/modsecuritySummary';
import type { SuricataEveSummary } from '../analysis/suricataEveSummary';
import type { RabbitmqSummary } from '../analysis/rabbitmqJsonSummary';
import type { MongoSummary } from '../analysis/mongodbJsonSummary';
import type { HaproxyHttpSummary } from '../analysis/haproxyHttpSummary';
import type { RedisServerSummary } from '../analysis/redisServerSummary';
import type { ReportAnalysis } from '../report/reportAnalysis';
import type { WindowsEventXmlSummary } from '../analysis/windowsEventXmlSummary';
import type { CriSummary } from '../analysis/criSummary';
import type { DockerJsonSummary } from '../analysis/dockerJsonSummary';
import type { SqlServerSummary } from '../analysis/sqlServerErrorSummary';
import type { JoomlaSummary } from '../analysis/joomlaSummary';
import type { PostfixSummary } from '../analysis/postfixSummary';
import type { SquidSummary } from '../analysis/squidSummary';
import type { UfwSummary } from '../analysis/ufwSummary';
import type { WindowsDhcpAuditSummary } from '../analysis/windowsDhcpAuditSummary';
import type { PfsenseFilterlogSummary } from '../analysis/pfsenseFilterlogSummary';
import type { SyslogSummary } from '../analysis/syslogSummary';
import type { NextcloudSummary } from '../analysis/nextcloudSummary';
import type { KubernetesEventsSummary } from '../analysis/kubernetesEventsSummary';
import type { PhpFpmSlowDashboardSummary } from '../analysis/phpFpmSlowDashboardSummary';
import type { ApacheErrorDashboardSummary } from '../analysis/apacheErrorDashboardSummary';
import type { AspnetCoreDashboardSummary } from '../analysis/aspnetCoreDashboardSummary';
import type { SystemdJournalDashboardSummary } from '../analysis/systemdJournalDashboardSummary';
import type { MysqlErrorDashboardSummary } from '../analysis/mysqlErrorDashboardSummary';
import type { MysqlSlowQueryDashboardSummary } from '../analysis/mysqlSlowQueryDashboardSummary';
import type { PostgresqlDashboardSummary } from '../analysis/postgresqlDashboardSummary';
import type { SpringBootDashboardSummary } from '../analysis/springBootDashboardSummary';
import type { Bind9QuerySummary } from '../analysis/bind9QuerySummary';
import type { Fail2banSummary } from '../analysis/fail2banSummary';
import type { OpenvpnSummary } from '../analysis/openvpnSummary';
import type { AwsVpcFlowSummary } from '../analysis/awsVpcFlowSummary';
import type { FortigateTrafficSummary } from '../analysis/fortigateTrafficSummary';
import type { WindowsFirewallSummary } from '../analysis/windowsFirewallSummary';
import type { ZeekConnSummary } from '../analysis/zeekConnSummary';
import type { IisW3cSummary } from '../analysis/iisW3cSummary';
import type { CaddyAccessSummary } from '../analysis/caddyAccessSummary';
import type { TraefikAccessSummary } from '../analysis/traefikAccessSummary';
import type { CloudflareHttpSummary } from '../analysis/cloudflareHttpSummary';
import type { DockerComposeSummary } from '../analysis/dockerComposeSummary';
import type { HttpAccessSummary } from '../analysis/httpAccessSummary';
import type { LaravelExceptionRanking } from '../analysis/laravelExceptionRanking';
import type { NginxSeverityAnalysis } from '../aggregation/nginxSeverity';
import type { LogDetectionResult } from '../detection/types';
import type { LogEntry, LogParseIssue } from '../parsers/types';
import type { NginxRouteRanking } from '../analysis/nginxRoutes';
import type { NginxProblemSummary } from '../analysis/nginxProblemPatterns';

/* ==========================================================
   LOGLENS — PROCESSING TYPES
========================================================== */

export type ProcessingStage = 'detecting' | 'parsing' | 'completed';

export interface LogProcessingProgress {
  stage: ProcessingStage;

  bytesRead: number;
  totalBytes: number;
  percent: number;

  processedLines: number;
  parsedLines: number;
  invalidLines: number;
}

/* ==========================================================
   PROCESSING OPTIONS
========================================================== */

export interface ProcessLogFileOptions {
  signal?: AbortSignal;

  onProgress?: (progress: LogProcessingProgress) => void;

  chunkSizeBytes?: number;

  maxStoredEntries?: number;
  maxStoredIssues?: number;

}

/* ==========================================================
   TEMPORAL AGGREGATION
========================================================== */

export interface LogTimeCounts {
  error: number;
  warn: number;
  critical: number;
  other: number;
}

export interface LogTimeBucket {
  time: number;
  counts: LogTimeCounts;
}

export interface LogTimeSeries {
  stepMs: number;
  buckets: LogTimeBucket[];
}

export interface LogTimeData {
  firstTime: number | null;
  lastTime: number | null;

  totalDated: number;

  all: LogTimeSeries;

  lastHour: LogTimeSeries;
  lastSixHours: LogTimeSeries;

  lastDay: LogTimeSeries;
  lastWeek: LogTimeSeries;
}

/* ==========================================================
   PROCESSING RESULT
========================================================== */

/** Full-file event totals; LogProcessingResult still reports physical lines separately. */
export interface SpringBootProcessingSummary {
  events: number;
  eventsWithTrace: number;
  eventsWithExceptionClass: number;
  truncatedTraceEvents: number;
}

export interface LaravelProcessingSummary {
  events: number;
  eventsWithTrace: number;
  eventsWithExceptionClass: number;
  truncatedTraceEvents: number;
}

export interface MysqlSlowQueryProcessingSummary {
  events: number;
  statements: number;
  administrativeCommands: number;
  bannerLines: number;
}

export interface PhpFpmSlowProcessingSummary {
  events: number;
  dumpFailures: number;
  frames: number;
}

export interface LogProcessingResult {
  reportAnalysis?: ReportAnalysis;
  cloudTrail?: CloudTrailSummary;
  kubernetesEvents?: KubernetesEventsSummary;
  windowsEventXml?: WindowsEventXmlSummary;
  detection: LogDetectionResult;

  format: string;

  entries: LogEntry[];
  issues: LogParseIssue[];

  totalNonEmptyLines: number;

  parsedLines: number;
  invalidLines: number;

  levelCounts: Record<string, number>;

  temporal?: LogTimeData;

  /** Recuentos para TODO el archivo Nginx (no solo las entradas retenidas). */
  nginxProblems?: NginxProblemSummary[];
  nginxRoutes?: NginxRouteRanking;
  nginxSeverity?: NginxSeverityAnalysis;
  httpAccess?: HttpAccessSummary;
  /** Full-file request counts, kept separate from origin access logs. */
  cloudflareHttp?: CloudflareHttpSummary;
  traefikAccess?: TraefikAccessSummary;
  caddyAccess?: CaddyAccessSummary;
  iisW3c?: IisW3cSummary;
  awsVpcFlow?: AwsVpcFlowSummary;
  zeekConn?: ZeekConnSummary;
  windowsFirewall?: WindowsFirewallSummary;
  bind9Query?: Bind9QuerySummary;
  openvpn?: OpenvpnSummary;
  fail2ban?: Fail2banSummary;
  fortigateTraffic?: FortigateTrafficSummary;
  nextcloud?: NextcloudSummary;
  syslog?: SyslogSummary;
  postfix?: PostfixSummary;
  ufw?: UfwSummary;
  squid?: SquidSummary;
  openssh?: OpenSshSummary;
  windowsDhcpAudit?: WindowsDhcpAuditSummary;
  pfsenseFilterlog?: PfsenseFilterlogSummary;
  joomla?: JoomlaSummary;
  sqlServer?: SqlServerSummary;
  redisServer?: RedisServerSummary;
  haproxyHttp?: HaproxyHttpSummary;
  dockerJson?: DockerJsonSummary;
  mongodbJson?: MongoSummary;
  elasticsearchServer?: ElasticsearchSummary;
  rabbitmqJson?: RabbitmqSummary;
  suricataEve?: SuricataEveSummary;
  modsecurity?: ModsecuritySummary;
  linuxAuditd?: AuditSummary;
  cri?: CriSummary;
  /** Physical lines in the Compose export, not inferred application events. */
  dockerCompose?: DockerComposeSummary;
  /** Event totals for the whole Laravel file, not just the retained preview. */
  laravel?: LaravelProcessingSummary & { exceptionRanking: ReturnType<LaravelExceptionRanking['result']> };

  springBoot?: SpringBootProcessingSummary & { dashboard: SpringBootDashboardSummary };
  tomcatCatalina?: SpringBootProcessingSummary & { dashboard: SpringBootDashboardSummary };

  postgresqlDashboard?: PostgresqlDashboardSummary;
  mysqlErrorDashboard?: MysqlErrorDashboardSummary;
  mysqlSlowQuery?: MysqlSlowQueryProcessingSummary;
  phpFpmSlow?: PhpFpmSlowProcessingSummary;
  phpError?: PhpErrorSummary;
  phpFpmSlowDashboard?: PhpFpmSlowDashboardSummary;
  apacheErrorDashboard?: ApacheErrorDashboardSummary;
  mysqlSlowQueryDashboard?: MysqlSlowQueryDashboardSummary;
  aspnetCoreDashboard?: AspnetCoreDashboardSummary;
  systemdJournalDashboard?: SystemdJournalDashboardSummary;

  truncatedEntries: boolean;
  truncatedIssues: boolean;
}
