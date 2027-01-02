import { opensshDetector } from './openssh.detector';
import { linuxAuditdDetector } from './linuxAuditd.detector';
import { phpErrorDetector } from './phpError.detector';
import { haproxyHttpDetector } from './haproxyHttp.detector';
import { tomcatCatalinaDetector } from './tomcatCatalina.detector';
import { elasticsearchServerDetector } from './elasticsearchServer.detector';
import { modsecurityDetector } from './modsecurity.detector';
import { suricataEveDetector } from './suricataEve.detector';
import { rabbitmqJsonDetector } from './rabbitmqJson.detector';
import { mongodbJsonDetector } from './mongodbJson.detector';
import { redisServerDetector } from './redisServer.detector';
import { criDetector } from './cri.detector';
import { dockerJsonDetector } from './dockerJson.detector';
import { sqlServerErrorDetector } from './sqlServerError.detector';
import { joomlaDetector } from './joomla.detector';
import { windowsDhcpAuditDetector } from './windowsDhcpAudit.detector';
import { postfixDetector } from './postfix.detector';
import { squidDetector } from './squid.detector';
import { ufwDetector } from './ufw.detector';
import { pfsenseFilterlogDetector } from './pfsenseFilterlog.detector';
import { syslogDetector } from './syslog.detector';
import { nextcloudDetector } from './nextcloud.detector';
import type { LogDetector } from '../types';

import { bind9QueryDetector } from './bind9Query.detector';
import { fail2banDetector } from './fail2ban.detector';
import { openvpnDetector } from './openvpn.detector';
import { awsVpcFlowDetector } from './awsVpcFlow.detector';
import { fortigateTrafficDetector } from './fortigateTraffic.detector';
import { windowsFirewallDetector } from './windowsFirewall.detector';
import { zeekConnDetector } from './zeekConn.detector';
import { iisW3cDetector } from './iisW3c.detector';
import { caddyAccessDetector } from './caddyAccess.detector';
import { traefikAccessDetector } from './traefikAccess.detector';
import { cloudflareHttpDetector } from './cloudflareHttp.detector';
import { dockerComposeDetector } from './dockerCompose.detector';
import { httpAccessDetector } from './httpAccess.detector';
import { laravelDetector } from './laravel.detector';
import { apacheErrorDetector } from './apacheError.detector';
import { nginxErrorDetector } from './nginxError.detector';
import { springBootDetector } from './springBoot.detector';
import { postgresqlJsonDetector } from './postgresqlJson.detector';
import { mysqlErrorDetector } from './mysqlError.detector';
import { aspnetCoreJsonDetector } from './aspnetCoreJson.detector';
import { systemdJournalJsonDetector } from './systemdJournalJson.detector';
import { phpFpmSlowDetector } from './phpFpmSlow.detector';
import { mysqlSlowQueryDetector } from './mysqlSlowQuery.detector';

/* ==========================================================
   LOGLENS — LOG DETECTOR REGISTRY
========================================================== */

/**
 * Central registry of supported log formats.
 *
 * To add a new format:
 *
 * 1. Create a detector implementing LogDetector.
 * 2. Import it here.
 * 3. Register it in this array.
 *
 * The main detection engine does not need changes.
 */
export const logDetectors: readonly LogDetector[] = [
  apacheErrorDetector,
  nginxErrorDetector,
  httpAccessDetector,
  laravelDetector,
  dockerComposeDetector,
  dockerJsonDetector,
  rabbitmqJsonDetector,
  suricataEveDetector,
  modsecurityDetector,
  mongodbJsonDetector,
  elasticsearchServerDetector,
  criDetector,
  cloudflareHttpDetector,
  traefikAccessDetector,
  caddyAccessDetector,
  iisW3cDetector,
  awsVpcFlowDetector,
  zeekConnDetector,
  windowsFirewallDetector,
  bind9QueryDetector,
  openvpnDetector,
  fail2banDetector,
  fortigateTrafficDetector,
  joomlaDetector,
  sqlServerErrorDetector,
  nextcloudDetector,
  syslogDetector,
  postfixDetector,
  ufwDetector,
  squidDetector,
  opensshDetector,
  pfsenseFilterlogDetector,
  windowsDhcpAuditDetector,
  springBootDetector,
  tomcatCatalinaDetector,
  postgresqlJsonDetector,
  mysqlErrorDetector,
  aspnetCoreJsonDetector,
  systemdJournalJsonDetector,
  mysqlSlowQueryDetector,
  phpFpmSlowDetector,
  redisServerDetector,
  haproxyHttpDetector,
  linuxAuditdDetector,
  phpErrorDetector,
];
