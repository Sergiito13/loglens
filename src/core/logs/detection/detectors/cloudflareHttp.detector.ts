import { CLOUDFLARE_HTTP_FORMAT, CLOUDFLARE_HTTP_NAME, parseCloudflareHttpLine } from '../../parsers/cloudflareHttp.parser';
import type { LogDetector } from '../types';

export const cloudflareHttpDetector: LogDetector = {
  id: CLOUDFLARE_HTTP_FORMAT,
  name: CLOUDFLARE_HTTP_NAME,
  matches: (line) => parseCloudflareHttpLine(line, 1) !== null,
};
