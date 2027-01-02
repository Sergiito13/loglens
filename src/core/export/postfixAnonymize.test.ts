import { expect,it } from 'vitest';
import { processLogFile } from '../logs/processing/processLogFile';
import { collectReportData } from '../logs/report/collectReportData';
import { prepareExport } from './anonymize';
import { availableCsvTables, prepareReportCsv } from '../logs/report/reportCsv';
import { prepareHtmlReport } from '../logs/report/reportHtml';
import { reportPreset } from '../logs/report/reportOptions';
const valid = '2027-01-01T10:00:00+02:00 private-host postfix/smtp[222]: ABC123DEF: to=<alice@example.test>, relay=secret-mx[192.0.2.3]:25, delay=2, delays=0/1/0/1, dsn=2.0.0, status=sent (private token)';
const fatal = 'Jan  1 08:00:01 private-host postfix/master[1234]: fatal: hidden recipient private opaque';
const malformed = 'malformed hidden recipient opaque 198.51.100.1';
const file=new File([valid+'\r\n'+fatal+'\r\n'+malformed+'\r\n'],'private-file.log');
const secrets=['alice','example.test','private-host','secret-mx','192.0.2.3','ABC123DEF','private token','hidden recipient','opaque','198.51.100.1','private-file'];
it('anonymizes raw Postfix records and malformed lines using only fixed labels and numeric observations',async()=>{
 for(const source of [{kind:'file' as const,file,format:'postfix-mail'},{kind:'rows' as const,format:'postfix-mail',rows:[valid,fatal,malformed].map((text,index)=>({number:index+1,text}))}]){
  const projected=await prepareExport(source);
  const rows=projected.text.trim().split(/\r?\n/u);
  expect(JSON.parse(rows[0])).toMatchObject({timestamp:'2027-01-01T08:00:00.000Z',category:'sent',deliveryStatus:'sent',level:'unknown',dsn:'2.0.0',delay:2});
  expect(rows[2]).toBe('[Registro no interpretado omitido]');
  expect(projected.counts.omitted).toBe(3);
  for(const secret of secrets)expect(projected.text).not.toContain(secret);
 }
 expect(await file.text()).toContain('private-host');
});
it('omits diagnostic text, arbitrary details and raw context in redacted report forms',async()=>{
 const result=await processLogFile(file);
 const report=await collectReportData(file,result);
 expect(report.context).not.toHaveLength(0);
 const markdown=await prepareExport({kind:'report',data:report,options:reportPreset('technical')});
 const csvDetails=prepareReportCsv(report,'details',true).text;
 const csvError=prepareReportCsv(report,'main-error',true).text;
 const html=prepareHtmlReport(report,true).html;
 for(const output of [markdown.text,csvDetails,csvError,html])for(const secret of secrets)expect(output).not.toContain(secret);
 expect(csvDetails).toContain('Postfix');
 expect(prepareReportCsv(report,'main-error',false).text).toContain('hidden recipient');
});

it('projects only recognized states even when remote replies mimic structured fields, and omits opaque identifiers from every report variant',async()=>{
 const opaque='opaque-canary-0xACED private-ID +unsafe-sheet';
 const lines=[
  valid.replace('private token',opaque+'; status=bounced (pretend); method=private-method; recipient=private-recipient'),
  'Jan  1 08:00:02 private-host postfix/smtp[1]: ABC123DEF: response says status=sent; '+opaque,
  'Jan  1 08:00:03 private-host postfix/master[2]: fatal: '+opaque+' https://example.test/secret?token=key',
  'Jan  1 08:00:04 private-host postfix/smtpd[3]: NOQUEUE: reject_warning: RCPT from '+opaque,
  'malformed '+opaque
 ];
 const f=new File([lines.join('\n')],'private-file.log');
 const result=await processLogFile(f);
 expect(result.postfix?.categories).toMatchObject({sent:1,bounced:0,rejected:0,rejectWarning:1,error:1,other:1});
 const raw=await prepareExport({kind:'file',file:f,format:'postfix-mail'});
 expect(raw.text.trim().split('\n').map((line,i)=>i===4?line:JSON.parse(line).category)).toEqual(['sent','other','error','rejectWarning','[Registro no interpretado omitido]']);
 const report=await collectReportData(f,result);
 const projections=[raw.text,prepareHtmlReport(report,true).html,
  ...availableCsvTables(report).map(table=>prepareReportCsv(report,table.id,true).text)];
 for(const preset of ['technical','incident','executive'] as const)projections.push((await prepareExport({kind:'report',data:report,options:reportPreset(preset)})).text);
 for(const projection of projections)for(const secret of [...secrets,'opaque-canary','private-ID','unsafe-sheet','private-method','private-recipient','https://','?token=key'])expect(projection).not.toContain(secret);
 expect((await f.text())).toContain(opaque);
});