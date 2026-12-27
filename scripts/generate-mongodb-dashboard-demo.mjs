import { writeFileSync } from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T09:00:00Z');
function add(sec,s,c,id,ctx,msg,attr){
  rows.push({t:{$date:new Date(base+sec*1000).toISOString()},s,c,id,ctx,msg,...(attr?{attr}:{})});
}
add(0,'I','CONTROL',20698,'initandlisten','MongoDB starting',{pid:4321,port:27017,dbPath:'/data/demo'});
for(let i=1;i<=240;i++){
 const sec=i*15, ctx='conn'+(i%8+1);
 add(sec,'I','NETWORK',22943,ctx,'Connection accepted',{connectionId:i%8+1,connectionCount:8});
 if(i%3===0){
   const ns=['shop.orders','shop.customers','warehouse.stock','analytics.reports'][i%4];
   const plan=i%4===0?'COLLSCAN':i%4===1?'IXSCAN { customerId: 1 }':i%4===2?'IXSCAN { sku: 1 }':'COLLSCAN';
   const returned=10+i%18, docs=plan==='COLLSCAN'?35000+i*315:returned+30;
   add(sec+1,'I','COMMAND',51803,ctx,'Slow query',{ns,planSummary:plan,durationMillis:plan==='COLLSCAN'?260+i*12:100+i%300,keysExamined:plan==='COLLSCAN'?0:docs,docsExamined:docs,nreturned:returned});
 }
 if(i>=70&&i<=90) add(sec+2,'E','STORAGE',900001,'Checkpointer','Synthetic checkpoint write failure',{reason:'demo disk I/O'});
 if(i>=150&&i<=160) add(sec+2,'E','REPL',900002,'repl-coordinator','Synthetic replication heartbeat failure',{reason:'demo timeout'});
 if(i%13===0)add(sec+3,'W','NETWORK',900003,ctx,'Synthetic connection latency warning');
 if(i%20===0)add(sec+4,'I','STORAGE',900004,'Checkpointer','Synthetic checkpoint completed');
}
add(3607,'I','COMMAND',51803,'conn4','Slow query',{ns:'analytics.reports',planSummary:'COLLSCAN'});
writeFileSync(process.argv[2]??'docs/examples/mongodb-dashboard-demo.ndjson',rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log(rows.length+' synthetic records');