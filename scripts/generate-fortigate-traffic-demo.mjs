import { writeFileSync } from 'node:fs';
const rows=[];
for(let i=0;i<320;i++){
 const burst=i>=100&&i<154;
 const action=burst&&i%3!==0?'deny':i%31===0?'client-rst':i%27===0?'ip-conn':i%17===0?'start':i%11===0?'timeout':i%7===0?'accept':'close';
 const date=new Date(Date.UTC(2026,11,30,8,Math.floor(i/4),i%4*11));
 const denied=action==='deny', policy=denied?0:10+i%4, service=burst?'RDP':['HTTPS','DNS','SSH','NTP','SMB'][i%5];
 const src=burst?'192.0.2.71':'192.0.2.'+(10+i%13);
 const dst=burst?'198.51.100.45':i%19===0?'2001:db8::25':'198.51.100.'+(20+i%9);
 rows.push('date='+date.toISOString().slice(0,10)+' time='+date.toISOString().slice(11,19)+' tz="+0000" eventtime='+BigInt(date.getTime())*1000000n+' logid="0000000013" type="traffic" subtype="forward" level="notice" vd="root" srcip='+src+' dstip='+dst+' srcport='+(40000+i)+' dstport='+(burst?3389:[443,53,22,123,445][i%5])+' proto='+(['DNS','NTP'].includes(service)?17:6)+' srcintf="LAN" dstintf="'+(burst?'DMZ':'WAN1')+'" action="'+action+'" policyid='+policy+' policyname="'+(denied?'Implicit deny':['Office Internet','DNS outbound','Admin access','Infrastructure'][i%4])+'" service="'+service+'" sessionid='+(50000+i)+(i%13===0?'':' duration='+(i%80)+' sentbyte='+(denied?0:100+i*89)+' rcvdbyte='+(denied?0:340+i*457)+' sentpkt='+(i%30)+' rcvdpkt='+(i%87))+(i%29===0?' utmaction="block"':''));
}
rows.splice(130,0,'date=2026-12-30 time=08:32:00 logid="0000000013" type="traffic" subtype="forward" action="broken');
writeFileSync(new URL('../docs/examples/fortigate-traffic-dashboard-demo.log',import.meta.url),rows.join('\n')+'\n');
