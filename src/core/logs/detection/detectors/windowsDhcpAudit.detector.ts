import { countWindowsDhcpAuditMatches, WINDOWS_DHCP_AUDIT_FORMAT, WINDOWS_DHCP_AUDIT_NAME } from '../../parsers/windowsDhcpAudit.parser';
import type { LogDetector } from '../types';
export const windowsDhcpAuditDetector:LogDetector={id:WINDOWS_DHCP_AUDIT_FORMAT,name:WINDOWS_DHCP_AUDIT_NAME,matches:()=>false,countSampleMatches:countWindowsDhcpAuditMatches};
