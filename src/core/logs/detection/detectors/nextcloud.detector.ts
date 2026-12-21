import { NEXTCLOUD_FORMAT, NEXTCLOUD_NAME, readNextcloud } from '../../parsers/nextcloudSyntax';
import type { LogDetector } from '../types';

export const nextcloudDetector: LogDetector = {
  id: NEXTCLOUD_FORMAT,
  name: NEXTCLOUD_NAME,
  matches: line => readNextcloud(line) !== null,
};
