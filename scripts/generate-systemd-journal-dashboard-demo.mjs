import fs from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T06:00:00Z');
const services=['systemd-networkd.service','backup.service','nginx.service','postgresql.service','systemd-journald.service','systemd-resolved.service','kernel'];
const messages=['Link status updated','Backup verification complete','Worker process started','Checkpoint complete','Journal rotated','DNS cache updated','Device initialized'];
for(let i=0;i<270;i++){
 const j=i%services.length, second=i*24, incident=(i>=42&&i<59)||(i>=155&&i<177)||(i>=230&&i<241);
 const service=incident?(i<100?'backup.service':i<200?'systemd-networkd.service':'postgresql.service'):services[j];
 const priority=incident?(i%4===0?'4':i%9===0?'2':'3'):(i%12===0?'5':i%27===0?'7':'6');
 const message=incident?(i<100?'Backup destination unavailable; retry scheduled':i<200?'Carrier lost; DHCP lease renewal failed':'Storage latency exceeded checkpoint budget'):messages[j];
 rows.push(JSON.stringify({__REALTIME_TIMESTAMP:String(BigInt(base+second*1000)*1000n),__MONOTONIC_TIMESTAMP:String(BigInt(second)*1000000n),__CURSOR:'s=demo;i='+i,_BOOT_ID:(i<135?'a':'b').repeat(32),_HOSTNAME:i%5===0?'storage-lab':'edge-lab',_SYSTEMD_UNIT:service,PRIORITY:priority,MESSAGE:message}));
}
rows.push(JSON.stringify({__REALTIME_TIMESTAMP:String(BigInt(base+6500000)*1000n),__CURSOR:'s=demo;i=270',_BOOT_ID:'b'.repeat(32),_HOSTNAME:'edge-lab',MESSAGE:'Priority missing from export'}));
rows.push('{malformed');
fs.writeFileSync(process.argv[2],rows.join('\n')+'\n');