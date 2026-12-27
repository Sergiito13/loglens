import { writeFileSync } from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T09:00:00Z');
function add(sec,process,message){
 const stamp=new Date(base+sec*1000).toISOString().replace('T',' ').replace('Z','');
 rows.push(stamp+' '+process.padEnd(12)+' '+message);
}
function diagnostic(sec,process,code,severity,state,detail){
 add(sec,process,'Error: '+code+', Severity: '+severity+', State: '+state+'.');
 if(detail)add(sec,process,detail);
}
add(0,'Server','Microsoft SQL Server 2022 synthetic diagnostic demo');
add(1,'Server','SQL Server is starting.');
for(let i=1;i<=180;i++){
  const sec=i*20;
  add(sec,'spid'+(50+i%5),'Synthetic scheduled database activity completed.');
  if(i%10===0)add(sec+1,'Backup','Database backed up. Database: demo_orders.');
  if(i>=30&&i<=45)diagnostic(sec+2,'Logon',18456,14,i%3===0?8:5,'Login failed for user demo_account. Synthetic diagnostic detail.');
  if(i>=70&&i<=78)diagnostic(sec+3,'spid52',9002,17,2,'Transaction log for database demo_orders is full. Synthetic diagnostic detail.');
  if(i===90||i===91||i===92)diagnostic(sec+4,'spid53',824,24,2,'Logical consistency-based I/O error in demo database. Synthetic detail.');
  if(i===95)diagnostic(sec+2,'spid53',825,10,1,'A read succeeded after retry. Synthetic detail.');
  if(i>=120&&i<=125)diagnostic(sec+2,'spid54',1205,13,51,'A transaction was chosen as the deadlock victim. Synthetic detail.');
}
writeFileSync(process.argv[2]??'docs/examples/sql-server-dashboard-demo.log',rows.join('\n')+'\n');
console.log(rows.length+' synthetic records');