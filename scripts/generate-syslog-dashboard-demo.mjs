import fs from 'node:fs';
const base=Date.parse('2026-12-27T06:00:00Z');
const services=[['edge-lab','nginx',16,'Request completed'],['db-lab','postgres',3,'Checkpoint completed'],['router-lab','routerd',17,'Link status updated'],['worker-lab','backup',3,'Backup completed'],['edge-lab','sshd',10,'Session closed'],['db-lab','kernel',0,'Device status updated']];
const rows=[];
for(let i=0;i<235;i++){
 const incident=(i>=42&&i<59)||(i>=118&&i<141)||(i>=195&&i<209);
 const [host,app,facility,message]=incident?(i<80?['worker-lab','backup',3,'Backup target unavailable']:i<165?['router-lab','routerd',17,'Link monitor: carrier lost']:['db-lab','postgres',3,'Checkpoint storage latency high']):services[i%services.length];
 const severity=incident?(i%4===0?4:i%13===0?2:3):i%11===0?5:6;
 const pri=facility*8+severity;
 const dt=new Date(base+i*32000).toISOString();
 if(i%11===0) rows.push('<'+pri+'>Dec 27 '+dt.slice(11,19)+' '+host+' '+app+'[412]: '+message);
 else if(i%19===0) rows.push('Dec 27 '+dt.slice(11,19)+' '+host+' '+app+': message without PRI');
 else rows.push('<'+pri+'>1 '+dt+' '+host+' '+app+' 412 '+(incident?'INCIDENT':'HEARTBEAT')+' - '+message);
}
rows.push('uninterpretable synthetic line');
fs.writeFileSync(process.argv[2],rows.join('\n')+'\n');