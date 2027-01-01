import { FAIL2BAN_FORMAT, FAIL2BAN_NAME, parseFail2banLine } from '../../parsers/fail2ban.parser';
import type { LogDetector } from '../types';
export const fail2banDetector:LogDetector={id:FAIL2BAN_FORMAT,name:FAIL2BAN_NAME,matches:line=>parseFail2banLine(line,1)!==null};