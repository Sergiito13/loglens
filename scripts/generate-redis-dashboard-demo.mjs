import { writeFileSync } from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T09:00:00Z');
const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function add(sec,pid,role,marker,message){
  const d=new Date(base+sec*1000), stamp=d.toISOString();
  rows.push(pid+':'+role+' '+stamp.slice(8,10)+' '+month[d.getUTCMonth()]+' '+stamp.slice(0,4)+' '+stamp.slice(11,23)+' '+marker+' '+message);
}
add(0,326,'M','#','WARNING Memory overcommit must be enabled! Without it, a background save or replication may fail under low memory condition.');
add(1,326,'M','*','Server initialized');
add(2,326,'M','*','Ready to accept connections tcp');
for(let i=1;i<=240;i++){
 const sec=i*15;
 add(sec,326,'M','.',(8+i%17)+' clients connected (1 replicas), '+(982432+((i*17771)%1800000)+(i>90&&i<120?9500000:0))+' bytes in use');
 if(i%4===0){
   add(sec+1,326,'M','*','100 changes in 60 seconds. Saving...');
   add(sec+2,326,'M','*','Background saving started by pid '+(800+i));
   add(sec+3,800+i,'C','*','DB saved on disk');
   add(sec+4,326,'M','*','Background saving terminated with success');
 }
 if(i%15===0) add(sec+5,328,'S','*','MASTER <-> REPLICA sync: Finished with success');
 if(i===90||i===160){
   add(sec+6,328,'S','#','Connection with master lost.');
   add(sec+7,329,'X','#','+sdown master cache-primary 192.0.2.10 6379');
   add(sec+8,329,'X','#','+odown master cache-primary 192.0.2.10 6379 #quorum 2/2');
   add(sec+9,329,'X','*','+try-failover master cache-primary 192.0.2.10 6379');
   add(sec+10,329,'X','*','+switch-master cache-primary 192.0.2.10 6379 192.0.2.11 6379');
   add(sec+11,328,'S','*','Connecting to MASTER 192.0.2.11:6379');
   add(sec+12,328,'S','*','MASTER <-> REPLICA sync: Finished with success');
 }
 if(i===210) add(sec+6,326,'M','#',"Can't save in background: fork: Cannot allocate memory");
}
writeFileSync(process.argv[2]??'docs/examples/redis-dashboard-demo.log',rows.join('\n')+'\n');
console.log(rows.length+' synthetic records');