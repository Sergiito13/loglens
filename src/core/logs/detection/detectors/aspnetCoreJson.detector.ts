import {
  ASPNET_CORE_JSON_FORMAT,
  ASPNET_CORE_JSON_NAME,
  parseAspnetCoreJsonLine,
} from '../../parsers/aspnetCoreJson.parser';
import type { LogDetector } from '../types';

export const aspnetCoreJsonDetector: LogDetector = {
  id: ASPNET_CORE_JSON_FORMAT,
  name: ASPNET_CORE_JSON_NAME,
  matches: (line) => parseAspnetCoreJsonLine(line, 1) !== null,
};
