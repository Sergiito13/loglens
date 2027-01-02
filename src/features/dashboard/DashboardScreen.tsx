import { OPENSSH_FORMAT } from '../../core/logs/parsers/openssh.parser';
import { OpenSshDashboard } from './formats/openssh/OpenSshDashboard';
import { LINUX_AUDITD_FORMAT } from '../../core/logs/parsers/linuxAuditd.parser';
import { LinuxAuditdDashboard } from './formats/linux-auditd/LinuxAuditdDashboard';
import { CLOUDTRAIL_FORMAT } from '../../core/logs/parsers/cloudTrailSyntax';
import { CloudTrailDashboard } from './formats/aws-cloudtrail/CloudTrailDashboard';
import { PHP_ERROR_FORMAT } from '../../core/logs/parsers/phpError.parser';
import { PhpErrorDashboard } from './formats/php-error/PhpErrorDashboard';
import { HAPROXY_HTTP_FORMAT } from '../../core/logs/parsers/haproxyHttp.parser';
import { HaproxyHttpDashboard } from './formats/haproxy-http/HaproxyHttpDashboard';
import { TOMCAT_CATALINA_FORMAT } from '../../core/logs/parsers/tomcatCatalina.parser';
import { ELASTICSEARCH_SERVER_FORMAT } from '../../core/logs/parsers/elasticsearchServer.parser';
import { ElasticsearchDashboard } from './formats/elasticsearch-server/ElasticsearchDashboard';
import { MODSECURITY_FORMAT } from '../../core/logs/parsers/modsecurity.parser';
import { ModsecurityDashboard } from './formats/modsecurity/ModsecurityDashboard';
import { SURICATA_EVE_FORMAT } from '../../core/logs/parsers/suricataEve.parser';
import { SuricataEveDashboard } from './formats/suricata-eve/SuricataEveDashboard';
import { RABBITMQ_JSON_FORMAT } from '../../core/logs/parsers/rabbitmqJson.parser';
import { RabbitmqDashboard } from './formats/rabbitmq-json/RabbitmqDashboard';
import { MONGODB_JSON_FORMAT } from '../../core/logs/parsers/mongodbJson.parser';
import { MongodbDashboard } from './formats/mongodb-json/MongodbDashboard';
import { REDIS_SERVER_FORMAT } from '../../core/logs/parsers/redisServer.parser';
import { RedisServerDashboard } from './formats/redis-server/RedisServerDashboard';
import { ReportButton } from './components/report/ReportButton';
import { ReportProvider } from './components/report/ReportProvider';
import { CRI_FORMAT } from '../../core/logs/parsers/cri.parser';
import { CriDashboard } from './formats/kubernetes-cri/CriDashboard';
import { DOCKER_JSON_FORMAT } from '../../core/logs/parsers/dockerJson.parser';
import { DockerJsonDashboard } from './formats/docker-json-file/DockerJsonDashboard';
import { SQL_SERVER_FORMAT } from '../../core/logs/parsers/sqlServerError.parser';
import { SqlServerDashboard } from './formats/sql-server/SqlServerDashboard';
import { JOOMLA_FORMAT } from '../../core/logs/parsers/joomlaSyntax';
import { JoomlaDashboard } from './formats/joomla/JoomlaDashboard';
import { WINDOWS_EVENT_XML_FORMAT } from '../../core/logs/parsers/windowsEventXmlSyntax';
import { WindowsEventXmlDashboard } from './formats/windows-event-xml/WindowsEventXmlDashboard';
import { POSTFIX_FORMAT } from '../../core/logs/parsers/postfix.parser';
import { PostfixDashboard } from './formats/postfix/PostfixDashboard';
import { SQUID_FORMAT } from '../../core/logs/parsers/squid.parser';
import { SquidDashboard } from './formats/squid/SquidDashboard';
import { UFW_FORMAT } from '../../core/logs/parsers/ufw.parser';
import { UfwDashboard } from './formats/ufw/UfwDashboard';
import { WINDOWS_DHCP_AUDIT_FORMAT } from '../../core/logs/parsers/windowsDhcpAudit.parser';
import { WindowsDhcpAuditDashboard } from './formats/windows-dhcp-audit/WindowsDhcpAuditDashboard';
import { PFSENSE_FILTERLOG_FORMAT } from '../../core/logs/parsers/pfsenseFilterlog.parser';
import { PfsenseFilterlogDashboard } from './formats/pfsense-filterlog/PfsenseFilterlogDashboard';
import { SYSLOG_FORMAT } from '../../core/logs/parsers/syslogSyntax';
import { SyslogDashboard } from './formats/syslog/SyslogDashboard';
import { NEXTCLOUD_FORMAT } from '../../core/logs/parsers/nextcloudSyntax';
import { NextcloudDashboard } from './formats/nextcloud/NextcloudDashboard';
import { BIND9_QUERY_FORMAT } from '../../core/logs/parsers/bind9Query.parser';
import { Bind9QueryDashboard } from './formats/bind9-query/Bind9QueryDashboard';
import { FAIL2BAN_FORMAT } from '../../core/logs/parsers/fail2ban.parser';
import { Fail2banDashboard } from './formats/fail2ban/Fail2banDashboard';
import { OPENVPN_FORMAT } from '../../core/logs/parsers/openvpn.parser';
import { OpenvpnDashboard } from './formats/openvpn/OpenvpnDashboard';
import { VPC_FORMAT } from '../../core/logs/parsers/awsVpcFlow.parser';
import { AwsVpcFlowDashboard } from './formats/aws-vpc-flow/AwsVpcFlowDashboard';
import { FORTIGATE_TRAFFIC_FORMAT } from '../../core/logs/parsers/fortigateTraffic.parser';
import { FortigateTrafficDashboard } from './formats/fortigate-traffic/FortigateTrafficDashboard';
import { WINDOWS_FIREWALL_FORMAT } from '../../core/logs/parsers/windowsFirewall.parser';
import { WindowsFirewallDashboard } from './formats/windows-firewall/WindowsFirewallDashboard';
import { ZEEK_CONN_FORMAT } from '../../core/logs/parsers/zeekConn.parser';
import { ZeekConnDashboard } from './formats/zeek-conn/ZeekConnDashboard';
import { IIS_W3C_FORMAT } from '../../core/logs/parsers/iisW3cSyntax';
import { IisW3cDashboard } from './formats/iis-w3c/IisW3cDashboard';
import { CADDY_ACCESS_FORMAT } from '../../core/logs/parsers/caddyAccessSyntax';
import { CaddyAccessDashboard } from './formats/caddy-access/CaddyAccessDashboard';
import { TRAEFIK_ACCESS_FORMAT } from '../../core/logs/parsers/traefikAccessSyntax';
import { TraefikAccessDashboard } from './formats/traefik-access/TraefikAccessDashboard';
import { KUBERNETES_EVENTS_FORMAT } from '../../core/logs/parsers/kubernetesEventsSyntax';
import { KubernetesEventsDashboard } from './formats/kubernetes-events/KubernetesEventsDashboard';
import { PHP_FPM_SLOW_FORMAT } from '../../core/logs/parsers/phpFpmSlowSyntax';
import { PhpFpmSlowDashboard } from './formats/php-fpm-slow/PhpFpmSlowDashboard';
import { APACHE_ERROR_FORMAT } from '../../core/logs/parsers/apacheError.parser';
import { ApacheErrorDashboard } from './formats/apache-error/ApacheErrorDashboard';
import { ApacheErrorImport } from './formats/apache-error/ApacheErrorImport';
import { CloudflareHttpDashboard } from './formats/cloudflare-http/CloudflareHttpDashboard';
import { CLOUDFLARE_HTTP_FORMAT } from '../../core/logs/parsers/cloudflareHttp.parser';
import { DockerComposeDashboard } from './formats/docker-compose/DockerComposeDashboard';
import { HttpAccessDashboard } from './formats/http-access/HttpAccessDashboard';
import { LaravelDashboard } from './formats/laravel/LaravelDashboard';
import { SpringBootDashboard } from './formats/spring-boot/SpringBootDashboard';
import { TomcatCatalinaDashboard } from './formats/tomcat-catalina/TomcatCatalinaDashboard';
import { SPRING_BOOT_FORMAT } from '../../core/logs/parsers/springBoot.parser';
import type { DashboardProps } from './types';

import { NginxErrorDashboard } from './formats/nginx-error/NginxErrorDashboard';

import { PostgresqlDashboard } from './formats/postgresql/PostgresqlDashboard';
import { POSTGRESQL_JSON_FORMAT } from '../../core/logs/parsers/postgresqlJson.parser';

import { ASPNET_CORE_JSON_FORMAT } from '../../core/logs/parsers/aspnetCoreJson.parser';
import { AspnetCoreDashboard } from './formats/aspnet-core/AspnetCoreDashboard';
import { MYSQL_ERROR_FORMAT } from '../../core/logs/parsers/mysqlError.parser';
import { MysqlErrorDashboard } from './formats/mysql-error/MysqlErrorDashboard';
import { MYSQL_SLOW_QUERY_FORMAT } from '../../core/logs/parsers/mysqlSlowQuery.parser';
import { MysqlSlowQueryImport } from './formats/mysql-slow-query/MysqlSlowQueryImport';
import { MysqlSlowQueryDashboard } from './formats/mysql-slow-query/MysqlSlowQueryDashboard';

import { SYSTEMD_JOURNAL_FORMAT } from '../../core/logs/parsers/systemdJournalJson.parser';
import { SystemdJournalDashboard } from './formats/systemd-journal/SystemdJournalDashboard';

import './DashboardScreen.css';

/**
 * Selecciona el dashboard correspondiente
 * al formato detectado por LogLens.
 */
export function DashboardScreen(props: DashboardProps) {
  return <ReportProvider file={props.file} result={props.result}><DashboardContent {...props} /></ReportProvider>;
}

function DashboardContent(props: DashboardProps) {
  switch (props.result.format) {
    case ELASTICSEARCH_SERVER_FORMAT:
      if (props.result.elasticsearchServer) return <ElasticsearchDashboard {...props} summary={props.result.elasticsearchServer} />;
      break;
    case LINUX_AUDITD_FORMAT:
      if (props.result.linuxAuditd) return <LinuxAuditdDashboard {...props} summary={props.result.linuxAuditd} />;
      break;
    case MODSECURITY_FORMAT:
      if (props.result.modsecurity) return <ModsecurityDashboard {...props} summary={props.result.modsecurity} />;
      break;
    case SURICATA_EVE_FORMAT:
      if (props.result.suricataEve) return <SuricataEveDashboard {...props} summary={props.result.suricataEve} />;
      break;
    case RABBITMQ_JSON_FORMAT:
      if (props.result.rabbitmqJson) return <RabbitmqDashboard {...props} summary={props.result.rabbitmqJson} />;
      break;
    case MONGODB_JSON_FORMAT:
      if (props.result.mongodbJson) return <MongodbDashboard {...props} summary={props.result.mongodbJson} />;
      break;
    case CRI_FORMAT:
      if (props.result.cri) return <CriDashboard {...props} summary={props.result.cri} />;
      break;
    case DOCKER_JSON_FORMAT:
      if (props.result.dockerJson) return <DockerJsonDashboard {...props} summary={props.result.dockerJson} />;
      break;
    case HAPROXY_HTTP_FORMAT:
      if (props.result.haproxyHttp) return <HaproxyHttpDashboard {...props} summary={props.result.haproxyHttp} />;
      break;
    case REDIS_SERVER_FORMAT:
      if (props.result.redisServer) return <RedisServerDashboard {...props} summary={props.result.redisServer} />;
      break;
    case SQL_SERVER_FORMAT:
      if (props.result.sqlServer) return <SqlServerDashboard {...props} summary={props.result.sqlServer} />;
      break;
    case JOOMLA_FORMAT:
      if (props.result.joomla) return <JoomlaDashboard {...props} summary={props.result.joomla} />;
      break;
    case WINDOWS_EVENT_XML_FORMAT:
      if (props.result.windowsEventXml) return <WindowsEventXmlDashboard {...props} summary={props.result.windowsEventXml} />;
      break;
    case POSTFIX_FORMAT:
      if (props.result.postfix) return <PostfixDashboard {...props} summary={props.result.postfix} />;
      break;
    case SQUID_FORMAT:
      if (props.result.squid) return <SquidDashboard {...props} summary={props.result.squid} />;
      break;
    case OPENSSH_FORMAT:
      if (props.result.openssh) return <OpenSshDashboard {...props} summary={props.result.openssh} />;
      break;
    case UFW_FORMAT:
      if (props.result.ufw) return <UfwDashboard {...props} summary={props.result.ufw} />;
      break;
    case WINDOWS_DHCP_AUDIT_FORMAT:
      if (props.result.windowsDhcpAudit) return <WindowsDhcpAuditDashboard {...props} summary={props.result.windowsDhcpAudit} />;
      break;
    case PFSENSE_FILTERLOG_FORMAT:
      if (props.result.pfsenseFilterlog) return <PfsenseFilterlogDashboard {...props} summary={props.result.pfsenseFilterlog} />;
      break;
    case SYSLOG_FORMAT:
      if (props.result.syslog) return <SyslogDashboard {...props} summary={props.result.syslog} />;
      break;
    case NEXTCLOUD_FORMAT:
      if (props.result.nextcloud) return <NextcloudDashboard {...props} summary={props.result.nextcloud} />;
      break;
    case FORTIGATE_TRAFFIC_FORMAT:
      if (props.result.fortigateTraffic) return <FortigateTrafficDashboard {...props} summary={props.result.fortigateTraffic} />;
      break;
    case BIND9_QUERY_FORMAT:
      if (props.result.bind9Query) return <Bind9QueryDashboard {...props} summary={props.result.bind9Query} />;
      break;
    case FAIL2BAN_FORMAT:
      if (props.result.fail2ban) return <Fail2banDashboard {...props} summary={props.result.fail2ban} />;
      break;
    case OPENVPN_FORMAT:
      if (props.result.openvpn) return <OpenvpnDashboard {...props} summary={props.result.openvpn} />;
      break;
    case VPC_FORMAT:
      if(props.result.awsVpcFlow) return <AwsVpcFlowDashboard {...props} summary={props.result.awsVpcFlow}/>;
      break;
    case WINDOWS_FIREWALL_FORMAT:
      if (props.result.windowsFirewall) return <WindowsFirewallDashboard {...props} summary={props.result.windowsFirewall} />;
      break;
    case ZEEK_CONN_FORMAT:
      if (props.result.zeekConn) return <ZeekConnDashboard {...props} summary={props.result.zeekConn} />;
      break;
    case IIS_W3C_FORMAT:
      if (props.result.iisW3c) return <IisW3cDashboard {...props} summary={props.result.iisW3c} />;
      break;
    case CADDY_ACCESS_FORMAT:
      if (props.result.caddyAccess) return <CaddyAccessDashboard {...props} summary={props.result.caddyAccess} />;
      break;
    case TRAEFIK_ACCESS_FORMAT:
      if (props.result.traefikAccess) return <TraefikAccessDashboard {...props} summary={props.result.traefikAccess} />;
      break;
    case CLOUDTRAIL_FORMAT:
      if (props.result.cloudTrail) return <CloudTrailDashboard {...props} summary={props.result.cloudTrail} />;
      break;
    case KUBERNETES_EVENTS_FORMAT:
      if (props.result.kubernetesEvents) return <KubernetesEventsDashboard {...props} summary={props.result.kubernetesEvents} />;
      break;
    case PHP_ERROR_FORMAT:
      if (props.result.phpError) return <PhpErrorDashboard {...props} summary={props.result.phpError} />;
      break;
    case PHP_FPM_SLOW_FORMAT:
      if (props.result.phpFpmSlow && props.result.phpFpmSlowDashboard)
        return <PhpFpmSlowDashboard {...props} summary={props.result.phpFpmSlow} dashboard={props.result.phpFpmSlowDashboard} />;
      break;
    case APACHE_ERROR_FORMAT:
      return props.result.apacheErrorDashboard
        ? <ApacheErrorDashboard {...props} summary={props.result.apacheErrorDashboard} />
        : <ApacheErrorImport {...props} />;
    case SYSTEMD_JOURNAL_FORMAT:
      if (props.result.systemdJournalDashboard) return <SystemdJournalDashboard {...props} summary={props.result.systemdJournalDashboard} />;
      break;
    case ASPNET_CORE_JSON_FORMAT:
      if (props.result.aspnetCoreDashboard) return <AspnetCoreDashboard {...props} summary={props.result.aspnetCoreDashboard} />;
      break;
    case MYSQL_SLOW_QUERY_FORMAT:
      return props.result.mysqlSlowQueryDashboard
        ? <MysqlSlowQueryDashboard {...props} summary={props.result.mysqlSlowQueryDashboard} />
        : <MysqlSlowQueryImport {...props} />;
    case MYSQL_ERROR_FORMAT:
      if (props.result.mysqlErrorDashboard) return <MysqlErrorDashboard {...props} summary={props.result.mysqlErrorDashboard} />;
      break;
    case POSTGRESQL_JSON_FORMAT:
      if (props.result.postgresqlDashboard) return <PostgresqlDashboard {...props} summary={props.result.postgresqlDashboard} />;
      break;
    case TOMCAT_CATALINA_FORMAT:
      if (props.result.tomcatCatalina) return <TomcatCatalinaDashboard {...props} summary={props.result.tomcatCatalina} />;
      break;
    case SPRING_BOOT_FORMAT:
      if (props.result.springBoot) return <SpringBootDashboard {...props} summary={props.result.springBoot} />;
      break;
    case CLOUDFLARE_HTTP_FORMAT:
      if (props.result.cloudflareHttp) return <CloudflareHttpDashboard {...props} summary={props.result.cloudflareHttp} />;
      break;
    case 'docker-compose':
      if (props.result.dockerCompose) return <DockerComposeDashboard {...props} summary={props.result.dockerCompose} />;
      break;
    case 'laravel':
      if (props.result.laravel) return <LaravelDashboard {...props} summary={props.result.laravel} />;
      break;
    case 'http-access':
      if (props.result.httpAccess) return <HttpAccessDashboard {...props} summary={props.result.httpAccess} />;
      break;
    case 'nginx-error':
      return <NginxErrorDashboard {...props} />;

  }
  return (
        <main className="ll-dash-page">
          <div className="ll-dash-container">
            <h1>Formato sin dashboard</h1>

            <p>El formato {props.result.format} todavía no tiene una vista de resultados.</p>

            <ReportButton />
            <button className="ll-dash-new" type="button" onClick={props.onNewFile}>
              Importar otro archivo
            </button>
          </div>
        </main>
  );
}
