import {awsVpcFlowParser,VPC_CATEGORIES} from '../../logs/parsers/awsVpcFlow.parser';
import {rankKeys} from '../../logs/analysis/awsVpcFlowSummary';
import type {EditorAdapter,EditorFilterDefinition} from './types';
const labels={interfaceId:'Interfaz',protocol:'Protocolo IP',source:'IP origen',destination:'IP destino',destinationPort:'Puerto destino'};
const rankFilters:EditorFilterDefinition[]=rankKeys.map(key=>({id:'vpc-'+key,label:labels[key],allLabel:'Todos',options:[],acceptsOption:value=>value.length>0&&value.length<=128,matches:({metadata},value)=>metadata[key]===value}));
export const awsVpcFlowAdapter:EditorAdapter={
 format:awsVpcFlowParser.format,parser:awsVpcFlowParser,problems:[],classifyProblem:()=>null,
 syntax:[{pattern:/\b(?:ACCEPT|REJECT|NODATA|SKIPDATA|OK)\b/gu,kind:'level'}],
 filters:[{id:'vpcCategory',label:'Estado observado',allLabel:'Todos',options:VPC_CATEGORIES.map(value=>({value,label:value})),matches:({metadata},value)=>metadata.category===value},{id:'vpcRecord',label:'Registro',allLabel:'Todos',options:[{value:'all',label:'Registros válidos'},{value:'bytes',label:'Con bytes'},{value:'packets',label:'Con paquetes'}],matches:({metadata},value)=>value==='all'||(['bytes','packets'].includes(value)&&typeof metadata[value]==='string')},...rankFilters],
 searchValues:({message,metadata,timestamp})=>[message,timestamp,...Object.values(metadata)],
 inspect:({message,metadata:m})=>({badge:{label:String(m.category),kind:'info'},message,fields:Object.entries(m).map(([id,value])=>({id,label:id,value})),actions:[]})
};
