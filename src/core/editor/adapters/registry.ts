import { opensshEditorAdapter } from './openssh.adapter';
import { linuxAuditdEditorAdapter } from './linuxAuditd.adapter';
import { cloudTrailEditorAdapter } from './cloudTrail.adapter';
import { phpErrorEditorAdapter } from './phpError.adapter';
import { haproxyHttpEditorAdapter } from './haproxyHttp.adapter';
import { tomcatCatalinaEditorAdapter } from './tomcatCatalina.adapter';
import { elasticsearchServerEditorAdapter } from './elasticsearchServer.adapter';
import { modsecurityEditorAdapter } from './modsecurity.adapter';
import { suricataEveEditorAdapter } from './suricataEve.adapter';
import { rabbitmqJsonEditorAdapter } from './rabbitmqJson.adapter';
import { mongodbJsonEditorAdapter } from './mongodbJson.adapter';
import { redisServerEditorAdapter } from './redisServer.adapter';
import { criEditorAdapter } from './cri.adapter';
import { dockerJsonEditorAdapter } from './dockerJson.adapter';
import { sqlServerEditorAdapter } from './sqlServerError.adapter';
import { joomlaEditorAdapter } from './joomla.adapter';
import { windowsEventXmlEditorAdapter } from './windowsEventXml.adapter';
import { postfixEditorAdapter } from './postfix.adapter';
import { squidEditorAdapter } from './squid.adapter';
import { ufwEditorAdapter } from './ufw.adapter';
import { windowsDhcpAuditEditorAdapter } from './windowsDhcpAudit.adapter';
import { pfsenseFilterlogEditorAdapter } from './pfsenseFilterlog.adapter';
import { syslogEditorAdapter } from './syslog.adapter';
import { nextcloudEditorAdapter } from './nextcloud.adapter';
import { bind9QueryEditorAdapter } from './bind9Query.adapter';
import { fail2banEditorAdapter } from './fail2ban.adapter';
import { openvpnEditorAdapter } from './openvpn.adapter';
import { awsVpcFlowAdapter } from './awsVpcFlow.adapter';
import { fortigateTrafficEditorAdapter } from './fortigateTraffic.adapter';
import { windowsFirewallEditorAdapter } from './windowsFirewall.adapter';
import { zeekConnEditorAdapter } from './zeekConn.adapter';
import { iisW3cEditorAdapter } from './iisW3c.adapter';
import { kubernetesEventsEditorAdapter } from './kubernetesEvents.adapter';
import { phpFpmSlowEditorAdapter } from './phpFpmSlow.adapter';
import { apacheErrorEditorAdapter } from './apacheError.adapter';
import { caddyAccessEditorAdapter } from './caddyAccess.adapter';
import { traefikAccessEditorAdapter } from './traefikAccess.adapter';
import { cloudflareHttpEditorAdapter } from './cloudflareHttp.adapter';
import { dockerComposeEditorAdapter } from './dockerCompose.adapter';
import { httpAccessEditorAdapter } from './httpAccess.adapter';
import { nginxErrorEditorAdapter } from './nginxError.adapter';
import { laravelEditorAdapter } from './laravel.adapter';
import { springBootEditorAdapter } from './springBoot.adapter';
import { postgresqlJsonEditorAdapter } from './postgresqlJson.adapter';
import { mysqlErrorEditorAdapter } from './mysqlError.adapter';
import { aspnetCoreJsonEditorAdapter } from './aspnetCoreJson.adapter';
import { systemdJournalJsonEditorAdapter } from './systemdJournalJson.adapter';
import { mysqlSlowQueryEditorAdapter } from './mysqlSlowQuery.adapter';
import type { EditorAdapter } from './types';

const adapters: ReadonlyMap<string, EditorAdapter> = new Map([
  [apacheErrorEditorAdapter.format, apacheErrorEditorAdapter],
  [phpFpmSlowEditorAdapter.format, phpFpmSlowEditorAdapter],
  [cloudTrailEditorAdapter.format, cloudTrailEditorAdapter],
  [phpErrorEditorAdapter.format, phpErrorEditorAdapter],
  [kubernetesEventsEditorAdapter.format, kubernetesEventsEditorAdapter],
  [nginxErrorEditorAdapter.format, nginxErrorEditorAdapter],
  [httpAccessEditorAdapter.format, httpAccessEditorAdapter],
  [laravelEditorAdapter.format, laravelEditorAdapter],
  [dockerComposeEditorAdapter.format, dockerComposeEditorAdapter],
  [cloudflareHttpEditorAdapter.format, cloudflareHttpEditorAdapter],
  [caddyAccessEditorAdapter.format, caddyAccessEditorAdapter],
  [nextcloudEditorAdapter.format, nextcloudEditorAdapter],
  [syslogEditorAdapter.format, syslogEditorAdapter],
  [postfixEditorAdapter.format, postfixEditorAdapter],
  [ufwEditorAdapter.format, ufwEditorAdapter],
  [squidEditorAdapter.format, squidEditorAdapter],
  [opensshEditorAdapter.format, opensshEditorAdapter],
  [windowsDhcpAuditEditorAdapter.format, windowsDhcpAuditEditorAdapter],
  [pfsenseFilterlogEditorAdapter.format, pfsenseFilterlogEditorAdapter],
  [windowsEventXmlEditorAdapter.format, windowsEventXmlEditorAdapter],
  [iisW3cEditorAdapter.format, iisW3cEditorAdapter],
  [awsVpcFlowAdapter.format, awsVpcFlowAdapter],
  [zeekConnEditorAdapter.format, zeekConnEditorAdapter],
  [windowsFirewallEditorAdapter.format, windowsFirewallEditorAdapter],
  [bind9QueryEditorAdapter.format, bind9QueryEditorAdapter],
  [openvpnEditorAdapter.format, openvpnEditorAdapter],
  [fail2banEditorAdapter.format, fail2banEditorAdapter],
  [fortigateTrafficEditorAdapter.format, fortigateTrafficEditorAdapter],
  [joomlaEditorAdapter.format, joomlaEditorAdapter],
  [sqlServerEditorAdapter.format, sqlServerEditorAdapter],
  [redisServerEditorAdapter.format, redisServerEditorAdapter],
  [haproxyHttpEditorAdapter.format, haproxyHttpEditorAdapter],
  [dockerJsonEditorAdapter.format, dockerJsonEditorAdapter],
  [rabbitmqJsonEditorAdapter.format, rabbitmqJsonEditorAdapter],
  [suricataEveEditorAdapter.format, suricataEveEditorAdapter],
  [modsecurityEditorAdapter.format, modsecurityEditorAdapter],
  [linuxAuditdEditorAdapter.format, linuxAuditdEditorAdapter],
  [mongodbJsonEditorAdapter.format, mongodbJsonEditorAdapter],
  [elasticsearchServerEditorAdapter.format, elasticsearchServerEditorAdapter],
  [criEditorAdapter.format, criEditorAdapter],
  [traefikAccessEditorAdapter.format, traefikAccessEditorAdapter],
  [springBootEditorAdapter.format, springBootEditorAdapter],
  [tomcatCatalinaEditorAdapter.format, tomcatCatalinaEditorAdapter],
  [postgresqlJsonEditorAdapter.format, postgresqlJsonEditorAdapter],
  [mysqlErrorEditorAdapter.format, mysqlErrorEditorAdapter],
  [aspnetCoreJsonEditorAdapter.format, aspnetCoreJsonEditorAdapter],
  [systemdJournalJsonEditorAdapter.format, systemdJournalJsonEditorAdapter],
  [mysqlSlowQueryEditorAdapter.format, mysqlSlowQueryEditorAdapter],
]);

/** Non-throwing lookup for the UI, which must be able to display worker errors. */
export function findEditorAdapter(format: string): EditorAdapter | undefined {
  return adapters.get(format);
}

/** Use stable detector identifiers, never translated display names. */
export function getEditorAdapter(format: string): EditorAdapter {
  const adapter = findEditorAdapter(format);
  if (!adapter) throw new Error(`El explorador aún no admite el formato: ${format}`);
  return adapter;
}
