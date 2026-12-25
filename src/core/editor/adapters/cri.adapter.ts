import { criParser } from '../../logs/parsers/cri.parser';
import type { EditorAdapter } from './types';

export const criEditorAdapter:EditorAdapter={
  format:criParser.format,parser:criParser,problems:[],classifyProblem:()=>null,
  syntax:[{pattern:/^\d{4}-\d{2}-\d{2}T[^ ]+/gu,kind:'date'}],
  filters:[
    {id:'stream',label:'Flujo',allLabel:'Ambos flujos',options:['stdout','stderr'].map(value=>({value,label:value})),matches:(entry,value)=>entry.metadata.stream===value},
    {id:'tag',label:'Etiqueta',allLabel:'Todas las etiquetas',options:[{value:'P',label:'P (fragmento)'},{value:'F',label:'F (final)'}],matches:(entry,value)=>entry.metadata.tag===value},
  ],
  searchValues:entry=>[entry.message,entry.metadata.stream,entry.metadata.tag,entry.metadata.sourceTimestamp],
  inspect(entry){
    return {badge:{label:entry.level+' · '+entry.metadata.tag,kind:'level-info'},message:entry.message,
      fields:[
        {id:'time',label:'Fecha original',value:entry.metadata.sourceTimestamp},
        {id:'utc',label:'UTC',value:entry.timestamp},
        {id:'stream',label:'Flujo',value:entry.metadata.stream},
        {id:'tag',label:'Etiqueta física',value:entry.metadata.tag},
      ],actions:[{id:'cri-stream',label:'Ver este flujo',filters:{stream:entry.level}}]};
  },
};
