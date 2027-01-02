import { squidParser, squidStatusLabel } from '../../logs/parsers/squid.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
const rankedFields=[['squidTag','Etiqueta resultado','resultTag'],['squidStatus','Código registrado','status'],['squidMethod','Método','method'],['squidClient','Cliente','client'],['squidHierarchy','Jerarquía','hierarchy'],['squidMedia','Tipo de contenido','mediaType']] as const;
const exact=(id:string,label:string,field:string):EditorFilterDefinition=>({id,label,allLabel:'Todos',options:[],acceptsText:v=>field==='status'?/^(?:0|000|[1-6]\d\d)$/u.test(v):v.length>0&&v.length<=256&&/^[!-~]+$/u.test(v),matches:(entry,value)=>field==='status'?Number(entry.metadata.status)===Number(value):String(entry.metadata[field]??'')===value});
const fields=[['timestamp','Fecha UTC'],['elapsedMs','Duración (ms)'],['client','Cliente'],['resultTag','Etiqueta resultado'],['status','Código registrado'],['bytes','Bytes entregados'],['method','Método'],['uri','URI original'],['ident','Identidad registrada'],['hierarchy','Jerarquía'],['peer','Destino jerárquico'],['mediaType','Tipo de contenido']] as const;
export const squidEditorAdapter:EditorAdapter={
 format:squidParser.format,parser:squidParser,problems:[],classifyProblem:()=>null,
 filters:[{id:'squidRecord',label:'Registro Squid',allLabel:'Todos',options:[{value:'valid',label:'Registros válidos'},{value:'invalid',label:'Líneas sin interpretar'}],matches:(_entry,value)=>value==='valid'},
 ...rankedFields.map(([id,label,field])=>exact(id,label,field))],
 syntax:[{pattern:/\b(?:TCP|UDP|NONE)(?:_[A-Z0-9]+)*\/[45]\d\d\b/gu,kind:'level-warn'},{pattern:/\b(?:TCP|UDP|NONE)(?:_[A-Z0-9]+)*\/[123]\d\d\b/gu,kind:'level-info'},{pattern:/^\s*\d+\.\d{3}\b/gu,kind:'date'}],
 searchValues:entry=>[entry.raw,entry.message,...Object.values(entry.metadata)],
 inspect(entry){const status=Number(entry.metadata.status);return {badge:{label:squidStatusLabel(status),kind:status>=400?'level-warn':'level-info'},message:entry.message,
 fields:fields.map(([id,label])=>({id,label,value:id==='timestamp'?entry.timestamp:entry.metadata[id]})),
 actions:rankedFields.filter(([, ,field])=>entry.metadata[field]!==null).map(([id,label,field])=>({id:'jump-'+id,label:'Ver '+label,filters:{[id]:String(entry.metadata[field])}}))};}
};
