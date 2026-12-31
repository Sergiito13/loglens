import { expect, it } from 'vitest';
import { prepareExport } from '../../export/anonymize';
import { generateMarkdownReport } from './generateMarkdownReport';
import { reportPreset, normalizeReportOptions } from './reportOptions';
import type { ReportData } from './reportData';

const data: ReportData = {
  filename: 'private-client.log', format: 'Nginx error',
  analysis: {physicalLines: 12, first: '2026-12-30T10:00:00', last:'2026-12-30T12:09:00',
    levels:{error:4,warn:7,info:1},mainError:{message:'email=demo@example.test token=secret',level:'error',count:3,first:'2026-12-30T10:05:00',last:'2026-12-30T12:03:00',line:2,lastLine:10,metadata:{}},
    errorCount:4, rankingLimited:false, peaks:[{start:Date.UTC(2026,11,30,12),count:3},{start:Date.UTC(2026,11,30,10),count:1}],
    peakStepMs:3600000,undatedErrors:0,hasZonelessDates:true},
  details:Array.from({length:6},(_,i)=>({label:'Métrica '+i,value:i})),
  context:[{line:2,text:'Authorization: Bearer private-token',truncated:false},{line:3,text:'partial-secret',truncated:true}],
};

it('preserves the original technical report when no customization is supplied',()=>{
  expect(generateMarkdownReport(data, reportPreset('technical'))).toBe(generateMarkdownReport(data));
  expect(generateMarkdownReport(data)).toContain('## Contexto del error principal');
});
it('renders concise executive summary without original context and discloses omitted format metrics',()=>{
  const md=generateMarkdownReport(data,reportPreset('executive'));
  expect(md).toContain('# Informe ejecutivo de LogLens');
  expect(md).toContain('Errores reconocidos: 4');
  expect(md).toContain('Métrica 0');
  expect(md).not.toContain('Métrica 5');
  expect(md).toContain('2 indicadores adicionales');
  expect(md).not.toContain('private-token');
  expect(md.length).toBeLessThan(generateMarkdownReport(data).length);
});
it('renders incident chronology sorted by observed interval, caveats, evidence lines and priorities',()=>{
  const md=generateMarkdownReport(data,reportPreset('incident'));
  expect(md).toContain('# Informe de incidentes de LogLens');
  expect(md).toContain('## Cronología de intervalos observados');
  const chronology=md.split('## Cronología de intervalos observados')[1]!.split('##')[0]!;
  expect(chronology.indexOf('2026-12-30T10:00:00')).toBeLessThan(chronology.indexOf('2026-12-30T12:00:00'));
  expect(chronology).not.toContain('2026-12-30T10:00:00Z');
  expect(md).toContain('sin asumir');
  expect(md).toContain('Primera línea en el archivo: 2');
  expect(md).toContain('## Prioridades de revisión');
  expect(md).toContain('no demuestra la causa');
  expect(md).toContain('| warn | 7 |');
});
it('does not infer an incident in empty or warning-only logs and discloses data gaps',()=>{
  const warningOnly:ReportData={...data,analysis:{...data.analysis,first:null,last:null,levels:{warn:5},mainError:null,errorCount:0,peaks:[],undatedErrors:0},details:[],context:[]};
  const md=generateMarkdownReport(warningOnly,reportPreset('incident'));
  expect(md).toContain('Errores reconocidos: 0');
  expect(md).toContain('No hay errores con fecha');
  expect(md).toContain('No demuestra ausencia de incidentes');
  expect(md).toContain('Sin información específica disponible');
  expect(md).not.toContain('Prioridad 1: corregir');
});
it('supports explicit section selection without altering the underlying report or mandatory summary',()=>{
  const before=JSON.stringify(data);
  const md=generateMarkdownReport(data,{preset:'technical',sections:['levels']});
  expect(md).toContain('## Resumen');
  expect(md).toContain('| warn | 7 |');
  for(const heading of ['## Error principal','## Picos de errores','## Contexto del error principal','## Información específica del formato']) expect(md).not.toContain(heading);
  expect(md).not.toContain('private-token');
  expect(JSON.stringify(data)).toBe(before);
  expect(normalizeReportOptions({preset:'executive',sections:[]})).toEqual({preset:'executive',sections:[]});
});
it('generates selected anonymous incident report only after redaction, omitting filename and partial context',async()=>{
  const anon=await prepareExport({kind:'report',data:{...data,format:'private-client.log'},options:reportPreset('incident')});
  expect(anon.text).toContain('# Informe de incidentes de LogLens');
  expect(anon.text).toContain('## Prioridades de revisión');
  expect(anon.text).toContain('Contexto parcial omitido');
  for(const secret of ['private-client.log','demo@example.test','token=secret','private-token','partial-secret']) expect(anon.text).not.toContain(secret);
  expect(anon.filename).toBe('loglens-informe-redactado.md');
  const short=await prepareExport({kind:'report',data,options:{preset:'executive',sections:['levels']}});
  expect(short.text).toContain('# Informe ejecutivo de LogLens');
  expect(short.text).not.toContain('## Contexto del error principal');
  expect(short.counts.auth).toBe(0);
  expect(short.counts.email).toBe(0);
  expect(short.counts.omitted).toBe(1);
});

it('discloses missing times and bounded ranking without inventing evidence or an absolute timeline',()=>{
  const bounded:ReportData={...data,analysis:{...data.analysis,first:null,last:null,mainError:null,rankingLimited:true,peaks:[],undatedErrors:4,hasZonelessDates:false}};
  const md=generateMarkdownReport(bounded,reportPreset('incident'));
  expect(md).toContain('Ranking no disponible');
  expect(md).toContain('Errores sin fecha, excluidos de los picos: 4');
  expect(md).toContain('No hay fechas disponibles para correlacionar');
  expect(md).not.toContain('Primera línea en el archivo');
});
it('normalizes unknown and duplicate sections without enabling incident-only sections in other presets',()=>{
  expect(normalizeReportOptions({preset:'executive',sections:['timeline','levels','levels','unknown']})).toEqual({preset:'executive',sections:['levels']});
  expect(normalizeReportOptions(null)).toEqual(reportPreset('technical'));
});
