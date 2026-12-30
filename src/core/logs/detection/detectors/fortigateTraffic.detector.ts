import { isFortigateTrafficCandidate,FORTIGATE_TRAFFIC_FORMAT,FORTIGATE_TRAFFIC_NAME } from '../../parsers/fortigateTraffic.parser';
import type { LogDetector } from '../types';
export const fortigateTrafficDetector:LogDetector = {id:FORTIGATE_TRAFFIC_FORMAT,name:FORTIGATE_TRAFFIC_NAME,matches:isFortigateTrafficCandidate};
