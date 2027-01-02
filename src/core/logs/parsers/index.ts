import { opensshParser } from './openssh.parser';
import { linuxAuditdParser } from './linuxAuditd.parser';
import { cloudTrailParser } from './cloudTrail.parser';
import { phpErrorParser } from './phpError.parser';
import { haproxyHttpParser } from './haproxyHttp.parser';
import { tomcatCatalinaParser } from './tomcatCatalina.parser';
import { elasticsearchServerParser } from './elasticsearchServer.parser';
import { modsecurityParser } from './modsecurity.parser';
import { suricataEveParser } from './suricataEve.parser';
import { rabbitmqJsonParser } from './rabbitmqJson.parser';
import { mongodbJsonParser } from './mongodbJson.parser';
import { redisServerParser } from './redisServer.parser';
import { criParser } from './cri.parser';
import { dockerJsonParser } from './dockerJson.parser';
import { sqlServerErrorParser } from './sqlServerError.parser';
import { joomlaParser } from './joomla.parser';
import { windowsEventXmlParser } from './windowsEventXml.parser';
import { windowsDhcpAuditParser } from './windowsDhcpAudit.parser';
import { postfixParser } from './postfix.parser';
import { squidParser } from './squid.parser';
import { ufwParser } from './ufw.parser';
import { pfsenseFilterlogParser } from './pfsenseFilterlog.parser';
import { syslogParser } from './syslog.parser';
import { nextcloudParser } from './nextcloud.parser';
import type { LogParser } from './types';

import { bind9QueryParser } from './bind9Query.parser';
import { fail2banParser } from './fail2ban.parser';
import { openvpnParser } from './openvpn.parser';
import { awsVpcFlowParser } from './awsVpcFlow.parser';
import { fortigateTrafficParser } from './fortigateTraffic.parser';
import { windowsFirewallParser } from './windowsFirewall.parser';
import { zeekConnParser } from './zeekConn.parser';
import { iisW3cParser } from './iisW3c.parser';
import { caddyAccessParser } from './caddyAccess.parser';
import { traefikAccessParser } from './traefikAccess.parser';
import { cloudflareHttpParser } from './cloudflareHttp.parser';
import { dockerComposeParser } from './dockerCompose.parser';
import { apacheErrorParser } from './apacheError.parser';
import { nginxErrorParser } from './nginxError.parser';

/* ==========================================================
   LOGLENS — PARSER REGISTRY
========================================================== */

/**
 * Registry of supported log parsers.
 *
 * Adding a new format:
 *
 * 1. Implement the LogParser interface.
 * 2. Import the parser here.
 * 3. Register it in this array.
 *
 * No changes to the parsing engine are required.
 */

import { httpAccessParser } from './httpAccess.parser';

import { laravelParser } from './laravel.parser';
import { springBootParser } from './springBoot.parser';
import { postgresqlJsonParser } from './postgresqlJson.parser';
import { mysqlErrorParser } from './mysqlError.parser';
import { aspnetCoreJsonParser } from './aspnetCoreJson.parser';
import { systemdJournalJsonParser } from './systemdJournalJson.parser';
import { mysqlSlowQueryParser } from './mysqlSlowQuery.parser';

import { kubernetesEventsParser } from './kubernetesEvents.parser';
import { phpFpmSlowParser } from './phpFpmSlow.parser';

export const logParsers: readonly LogParser[] = [apacheErrorParser, nginxErrorParser, httpAccessParser, laravelParser, dockerComposeParser, dockerJsonParser, rabbitmqJsonParser, suricataEveParser, modsecurityParser, mongodbJsonParser, elasticsearchServerParser, criParser, cloudflareHttpParser, springBootParser, tomcatCatalinaParser, postgresqlJsonParser, mysqlErrorParser, aspnetCoreJsonParser, systemdJournalJsonParser, mysqlSlowQueryParser, phpFpmSlowParser, kubernetesEventsParser, cloudTrailParser, traefikAccessParser, caddyAccessParser, iisW3cParser, awsVpcFlowParser, zeekConnParser, windowsFirewallParser, bind9QueryParser, openvpnParser, fail2banParser, fortigateTrafficParser, joomlaParser, sqlServerErrorParser, nextcloudParser, syslogParser, postfixParser, ufwParser, squidParser, opensshParser, pfsenseFilterlogParser, windowsDhcpAuditParser, windowsEventXmlParser, redisServerParser, haproxyHttpParser, linuxAuditdParser, phpErrorParser];
