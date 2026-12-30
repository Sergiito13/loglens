import { parseSuricataEveLine, SURICATA_EVE_FORMAT, SURICATA_EVE_NAME } from '../../parsers/suricataEve.parser';
import type { LogDetector } from '../types';

export const suricataEveDetector:LogDetector={
  id:SURICATA_EVE_FORMAT, name:SURICATA_EVE_NAME,
  matches(line){
    const entry=parseSuricataEveLine(line,1);
    if(!entry)return false;
    const type=entry.metadata.eventType;
    // Do not identify generic protocol-shaped JSON without the exact EVE flow envelope,
    // except natively flowless types and rule alerts with explicit gid and signature_id.
    return typeof entry.metadata.flowId==='string'||type==='stats'||type==='arp'||type==='drop'||type==='anomaly'||
      type==='alert'&&typeof entry.metadata.signatureId==='number'&&typeof entry.metadata.gid==='number';
  },
};
