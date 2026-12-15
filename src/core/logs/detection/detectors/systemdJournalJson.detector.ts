import {
  isSystemdJournalJsonLine,
  SYSTEMD_JOURNAL_FORMAT,
  SYSTEMD_JOURNAL_NAME,
} from '../../parsers/systemdJournalJson.parser';
import type { LogDetector } from '../types';

export const systemdJournalJsonDetector: LogDetector = {
  id: SYSTEMD_JOURNAL_FORMAT,
  name: SYSTEMD_JOURNAL_NAME,
  matches: isSystemdJournalJsonLine,
};
