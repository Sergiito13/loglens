import { LINUX_AUDITD_FORMAT, LINUX_AUDITD_NAME, parseLinuxAuditdLine } from '../../parsers/linuxAuditd.parser';
import type { LogDetector } from '../types';

export const linuxAuditdDetector: LogDetector = {
  id: LINUX_AUDITD_FORMAT,
  name: LINUX_AUDITD_NAME,
  matches: line => parseLinuxAuditdLine(line, 1) !== null,
};
