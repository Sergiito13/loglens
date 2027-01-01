import { bind9QueryParser } from '../../logs/parsers/bind9Query.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
const fields={bindType:'recordType',bindDomain:'domain',bindClient:'client',bindDestination:'destination'} as const;
const labels={bindType:'Tipo DNS',bindDomain:'Nombre consultado',bindClient:'IP cliente',bindDestination:'IP destino'};
const filters:EditorFilterDefinition[]=Object.entries(fields).map(([id,key])=>({id,label:labels[id as keyof typeof labels],allLabel:'Todos',options:[],acceptsOption:v=>v.length>0&&v.length<=1024&&![...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127),matches:({metadata},v)=>metadata[key]===v}));
const extra=[['clientPort','Puerto cliente'],['recordClass','Clase DNS'],['flags','Banderas'],['recursionDesired','Recursion Desired'],['tcp','TCP'],['view','Vista'],['ecs','ECS']] as const;
export const bind9QueryEditorAdapter:EditorAdapter={format:bind9QueryParser.format,parser:bind9QueryParser,problems:[],classifyProblem:()=>null,
  syntax:[{pattern:/\bquery:/gu,kind:'level'}],
  filters:[...filters,{id:'bindTcp',label:'Transporte registrado',allLabel:'Todos',options:[{value:'tcp',label:'TCP'},{value:'notcp',label:'Sin bandera TCP'}],matches:({metadata},v)=>metadata.tcp===(v==='tcp')},{id:'bindRd',label:'Recursion Desired',allLabel:'Todos',options:[{value:'yes',label:'Activo'},{value:'no',label:'Inactivo'}],matches:({metadata},v)=>metadata.recursionDesired===(v==='yes')}],
  searchValues:({message,timestamp,metadata})=>[message,timestamp,...Object.values(metadata)],
  inspect:({message,timestamp,metadata})=>({badge:{label:'Consulta DNS',kind:'info'},message,fields:[{id:'timestamp',label:metadata.explicitZone?'Hora UTC':'Hora del registro (sin zona)',value:timestamp},...Object.entries(fields).map(([id,key])=>({id:key,label:labels[id as keyof typeof labels],value:metadata[key]})),...extra.map(([id,label])=>({id,label,value:metadata[id]}))],actions:[]})
};
