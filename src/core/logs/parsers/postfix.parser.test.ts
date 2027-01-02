import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from './parseLogText';
import { processLogFile } from '../processing/processLogFile';
import { readSyslog } from './syslogSyntax';

const delivery = 'ABC123DEF: to=<alice@example.test>, orig_to=<bob@example.test>, relay=mx.example.test[192.0.2.3]:25, conn_use=2, delay=1.5, delays=0.1/0.4/0.5/0.5, dsn=2.0.0, status=sent (250 queued as ZZZ; dsn=5.1.1, status=bounced (pretend))';
export const postfixLogs = [
  'Jan  1 08:15:00 private-host postfix/smtp[1234]: ' + delivery,
  '2027-01-01T10:15:01.123456+02:00 private-host postfix/lmtp[1235]: ' + delivery.replace('dsn=2.0.0, status=sent','dsn=4.4.1, status=deferred'),
  '<22>1 2027-01-01T08:15:02Z private-host postfix/local 1236 - - ' + delivery.replace('dsn=2.0.0, status=sent','dsn=5.1.1, status=bounced'),
  'Jan  1 08:15:03 private-host postfix/qmgr[1237]: ABC123DEF: from=<alice@example.test>, status=expired, returned to sender',
  'Jan  1 08:15:04 private-host postfix/submission/smtpd[1238]: NOQUEUE: reject: RCPT from mx.example.test[192.0.2.3]: 550 5.1.1 user unknown; to=<bob@example.test>',
  'Jan  1 08:15:05 private-host postfix/smtpd[1238]: NOQUEUE: reject_warning: RCPT from mx.example.test[192.0.2.3]: 550 5.1.1 user unknown',
  'Jan  1 08:15:06 private-host postfix/smtp[1239]: warning: reply from secret-host: status=sent',
  'Jan  1 08:15:07 private-host postfix/master[1240]: fatal: private opaque secret',
  '2027-01-01T08:15:08 private-host postfix/qmgr[1237]: ABC123DEF: removed',
  'Jan  1 08:15:09 private-host postfix/qmgr[1237]: ABC123DEF: from=<alice@example.test>, status=force-expired, returned to sender',
];
const format='postfix-mail';

describe('Postfix native mail events',()=>{
  it('detects native daemon envelopes and preserves literal dates, queue IDs and exact observed outcome',()=>{
    expect(detectLogFormat(postfixLogs.join('\n')).format).toBe(format);
    const parsed=parseLogText(postfixLogs.join('\n'),format);
    expect(parsed.entries).toHaveLength(10);
    expect(parsed.entries[0]).toMatchObject({timestamp:null,metadata:{sourceTime:'Jan  1 08:15:00',host:'private-host',postfixProcess:'smtp',queueId:'ABC123DEF',category:'sent',deliveryStatus:'sent',dsn:'2.0.0',delay:1.5}});
    expect(parsed.entries[1]).toMatchObject({timestamp:'2027-01-01T08:15:01.123Z',metadata:{category:'deferred'}});
    expect(parsed.entries[2]).toMatchObject({timestamp:'2027-01-01T08:15:02.000Z',metadata:{category:'bounced'}});
    expect(parsed.entries[3].metadata).toMatchObject({category:'expired',deliveryStatus:null,queueId:'ABC123DEF'});
    expect(parsed.entries[4].metadata).toMatchObject({category:'rejected',queueId:null,noQueue:true,postfixProcess:'submission/smtpd'});
    expect(parsed.entries[5].metadata.category).toBe('rejectWarning');
    expect(parsed.entries[6]).toMatchObject({level:'warning',metadata:{category:'warning',deliveryStatus:null}});
    expect(parsed.entries[7]).toMatchObject({level:'fatal',metadata:{category:'error'}});
    expect(parsed.entries[8]).toMatchObject({timestamp:null,metadata:{sourceTime:'2027-01-01T08:15:08',category:'other'}});
    expect(parsed.entries[9].metadata).toMatchObject({category:'expired',queueStatus:'force-expired'});
    expect(parsed.entries[3].metadata.queueStatus).toBe('expired');
  });
  it('keeps generic Syslog and Fail2ban distinct; unknown timestamps and unanchored payloads do not fabricate mail decisions',()=>{
    const generic='Jan  1 08:15:00 host sshd[1234]: postfix/smtp[123]: status=sent';
    const fail2ban='2027-01-01 08:15:00,000 fail2ban.filter [123]: INFO [sshd] Found 192.0.2.1';
    expect(readSyslog(generic)).not.toBeNull();
    expect(detectLogFormat(generic).format).toBe('syslog');
    expect(detectLogFormat(fail2ban).format).toBe('fail2ban');
    expect(detectLogFormat(postfixLogs[0]+'\n'+generic).format).toBe('unknown');
    expect(parseLogText(generic,format).entries).toHaveLength(0);
    expect(parseLogText('2027-02-30T08:15:00Z host postfix/smtp[1]: '+delivery,format).entries).toHaveLength(0);
    const raw='Jan  1 08:15:00 host postfix/smtp[1]: ABC123DEF: remote said status=sent';
    expect(parseLogText(raw,format).entries[0]?.metadata.category).toBe('other');
    expect(parseLogText(postfixLogs[4].replace('NOQUEUE: reject:', 'NOQUEUE: reject_warning:'),format).entries[0]?.metadata.category).toBe('rejectWarning');
  });
  it('preserves a native postlogd zero-padded day without adding a year or timezone',()=>{
    const line=postfixLogs[0].replace('Jan  1','Jan 01');
    expect(detectLogFormat(line).format).toBe(format);
    expect(parseLogText(line,format).entries[0]).toMatchObject({timestamp:null,metadata:{sourceTime:'Jan 01 08:15:00',category:'sent'}});
  });
  it('streams records including repeated queue events and bounds preview; no inference of distinct messages',async()=>{
    const file=new Blob([postfixLogs.join('\r\n')+'\r\nmalformed private address alice@example.test']);
    const result=await processLogFile(file,{chunkSizeBytes:19,maxStoredEntries:1});
    expect(result).toMatchObject({format,parsedLines:10,invalidLines:1,postfix:{records:10,deliveryRecords:3,undated:8,categories:{sent:1,deferred:1,bounced:1,expired:2,rejected:1,rejectWarning:1,warning:1,error:1,other:1}}});
    expect(result.entries).toHaveLength(1);
    expect(result.reportAnalysis).toMatchObject({errorCount:1,mainError:{line:8,level:'fatal'}});
  });
});
