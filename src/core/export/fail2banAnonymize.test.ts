import { expect, it } from 'vitest';
import { prepareExport } from './anonymize';

it('projects only fixed Fail2ban facts and omits malformed and arbitrary text in anonymized export', async () => {
  const valid='2027-01-01 11:00:00,123 fail2ban.actions [999999]: NOTICE [customer-A] Ban private-host';
  const error='2027-01-01 11:00:01,123 fail2ban.server [999999]: ERROR private diagnostic';
  const raw=valid+'\r\n'+error+'\r\nmalformed private value\r\n';
  const file=new File([raw],'private.log');
  const results=await Promise.all([
    prepareExport({kind:'file',format:'fail2ban',file}),
    prepareExport({kind:'rows',format:'fail2ban',rows:[{number:1,text:valid},{number:2,text:error},{number:3,text:'malformed private value'}]})
  ]);
  for(const result of results){
    expect(result.text).not.toMatch(/customer-A|private|999999|\.server|\.actions|malformed/u);
    expect(result.text).toContain('"category":"ban"');
    expect(result.text).toContain('"level":"ERROR"');
    expect(result.text).toContain('[Registro no interpretado omitido]');
    expect(result.lines).toBe(3);
    expect(result.counts.omitted).toBe(3);
  }
  expect(await file.text()).toBe(raw);
});
it('omits arbitrary Fail2ban error/context text from the anonymized report',async()=>{
 const data={filename:'customer-private.log',format:'Fail2ban',analysis:{physicalLines:1,first:null,last:null,levels:{ERROR:1},mainError:{message:'unlabelled-private-diagnostic',level:'ERROR',count:1,first:null,last:null,line:1,lastLine:1,metadata:{module:'private-module'}},errorCount:1,rankingLimited:false,peaks:[],peakStepMs:3600000,undatedErrors:1,hasZonelessDates:false},details:[{label:'Registros Fail2ban',value:1}],context:[{line:1,text:'unlabelled-private-context',truncated:false}]};
 const result=await prepareExport({kind:'report',data});
 expect(result.text).not.toMatch(/private/u);
 expect(result.text).toContain('Registros Fail2ban');
});

import { prepareHtmlReport } from '../logs/report/reportHtml';
import { prepareReportCsv } from '../logs/report/reportCsv';
import { processLogFile } from '../logs/processing/processLogFile';
import { collectReportData } from '../logs/report/collectReportData';
import { generateMarkdownReport } from '../logs/report/generateMarkdownReport';
it('applies the same Fail2ban free-text omission to anonymized Markdown, HTML and CSV while preserving originals',async()=>{
 const file=new File(['2027-01-01 11:00:00,123 fail2ban.server [123]: ERROR customer-diagnostic-internal\n2027-01-01 11:00:01,123 fail2ban.actions [123]: NOTICE [customer-jail] Ban customer-host'],'private.log');
 const processed=await processLogFile(file);
 expect(processed.format).toBe('fail2ban');
 const data=await collectReportData(file,processed);
 const htmlSource={...data,format:processed.format};
 const md=await prepareExport({kind:'report',data});
 const html=prepareHtmlReport(htmlSource,true), csv=prepareReportCsv(htmlSource,'main-error',true);
 for(const output of [md.text,html.html,csv.text]){
   expect(output).not.toMatch(/customer-diagnostic-internal|customer-jail|customer-host/u);
   expect(output).toContain('Mensaje omitido');
 }
 for(const output of [generateMarkdownReport(data),prepareHtmlReport(htmlSource,false).html,prepareReportCsv(htmlSource,'main-error',false).text])
   expect(output).toContain('customer-diagnostic-internal');
 expect(html.counts.omitted).toBeGreaterThanOrEqual(2);
 expect(csv.counts.omitted).toBeGreaterThanOrEqual(2);
 expect(data.analysis.mainError?.message).toBe('customer-diagnostic-internal');
});
