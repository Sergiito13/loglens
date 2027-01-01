import {countWindowsFirewallMatches,WINDOWS_FIREWALL_FORMAT,WINDOWS_FIREWALL_NAME} from '../../parsers/windowsFirewall.parser';
import type {LogDetector} from '../types';
export const windowsFirewallDetector:LogDetector={id:WINDOWS_FIREWALL_FORMAT,name:WINDOWS_FIREWALL_NAME,matches:()=>false,countSampleMatches:countWindowsFirewallMatches};
