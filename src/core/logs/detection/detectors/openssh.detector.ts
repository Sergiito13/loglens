import { OPENSSH_FORMAT, OPENSSH_NAME, parseOpenSshLine } from '../../parsers/openssh.parser';
import type { LogDetector } from '../types';
export const opensshDetector:LogDetector={id:OPENSSH_FORMAT,name:OPENSSH_NAME,matches:line=>parseOpenSshLine(line,1)!==null};