import { hasRabbitmqEvidence, parseRabbitmqJsonLine, RABBITMQ_JSON_FORMAT, RABBITMQ_JSON_NAME } from '../../parsers/rabbitmqJson.parser';
import type { LogDetector } from '../types';

export const rabbitmqJsonDetector: LogDetector = {
  id: RABBITMQ_JSON_FORMAT,
  name: RABBITMQ_JSON_NAME,
  matches(line) {
    const entry = parseRabbitmqJsonLine(line, 1);
    return entry !== null && hasRabbitmqEvidence(entry);
  },
  countSampleMatches(lines) {
    const entries = lines.map((line, i) => parseRabbitmqJsonLine(line, i + 1));
    return entries.some(entry => entry !== null && hasRabbitmqEvidence(entry)) ? entries.filter(Boolean).length : 0;
  },
};
