import { writeFileSync } from 'node:fs';
const categories=['Demo.Services.Catalog','Demo.Services.Payment','Microsoft.AspNetCore.Hosting.Diagnostics','Demo.Workers.Queue','Demo.Api.Checkout','Microsoft.EntityFrameworkCore.Database.Command'];
const exceptionTypes=['System.InvalidOperationException','System.TimeoutException','System.Net.Http.HttpRequestException'];
const lines=Array.from({length:240},(_,i)=>{
 const LogLevel=i%37===0?'Critical':i%8===0?'Error':i%11===0?'Warning':i%19===0?'Trace':i%5===0?'Debug':'Information';
 const bad=['Critical','Error'].includes(LogLevel);
 const Category=bad&&i%2===0?categories[0]:categories[i%categories.length];
 const EventId=bad?101:i%11===0?9:i%5;
 const stamp=new Date(Date.UTC(2026,11,27,8,i*2)).toISOString();
 const Message=bad?'Synthetic operation failed':LogLevel==='Warning'?'Synthetic retry notice':'Synthetic activity';
 const req='DEMO-'+String(i%12+1).padStart(3,'0');
 return JSON.stringify({Timestamp:i%17===0?stamp.slice(0,-1):stamp,EventId,LogLevel,Category,Message,
   ...(bad?{Exception:i%37===0?'Rendered exception without qualified type':exceptionTypes[i%3]+': Synthetic error\n   at Demo.Services.Catalog.Load()'}:{}),
   State:{Message,'{OriginalFormat}':Message,...(i%31===0?{RequestId:'AMBIGUOUS'}:{})},
   ...(i%7===0?{}:{Scopes:[{Message:'Synthetic request',RequestId:req}]})
 });
});
lines.splice(41,0,'malformed synthetic record');
writeFileSync(new URL('../docs/examples/aspnet-core-dashboard-demo.log',import.meta.url),lines.join('\n')+'\n');
