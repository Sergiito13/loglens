import { MONGODB_JSON_FORMAT, MONGODB_JSON_NAME, parseMongodbJsonLine } from '../../parsers/mongodbJson.parser';
import type { LogDetector } from '../types';

export const mongodbJsonDetector: LogDetector = {
  id: MONGODB_JSON_FORMAT, name: MONGODB_JSON_NAME, matches: line => parseMongodbJsonLine(line, 1) !== null,
};
