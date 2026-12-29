import { writeFileSync } from 'node:fs';
const fields=['ts','uid','id.orig_h','id.orig_p','id.resp_h','id.resp_p','proto','service','duration','orig_bytes','resp_bytes','conn_state','local_orig','local_resp','missed_bytes','history','orig_pkts','orig_ip_bytes','resp_pkts','resp_ip_bytes'];
const types=['time','string','addr','port','addr','port','enum','string','interval','count','count','string','bool','bool','count','string','count','count','count','count'];
const header=['#separator \\x09','#set_separator\t,','#empty_field\t(empty)','#unset_field\t-','#path\tconn','#open\t2026-12-29-09-10-00',['#fields',...fields].join('\t'),['#types',...types].join('\t')];
const rows=[];
for(let i=0;i<196;i++) {
 const incident=i>=105&&i<146;
 const state=incident?['S0','S0','S0','REJ','RSTO','OTH'][i%6]:i%27===0?'S2':i%21===0?'RSTR':i%17===0?'S1':'SF';
 const proto=incident?'tcp':['tcp','tcp','udp','tcp','udp','icmp'][i%6];
 const port=incident?[22,443,445,8080,3389][i%5]:proto==='icmp'?0:proto==='udp'?53:[443,443,80,22][i%4];
 const app=state==='S0'||state==='REJ'?'-':port===53?'dns':port===443?'ssl':port===80?'http':port===22?'ssh':'-';
 const completed=state==='SF';
 const duration=state==='S0'?'-':i%36===0?(60+i*2).toFixed(3):(0.003+(i%21)*.17).toFixed(6);
 const a=state==='S0'?'-':completed?String(80+i*113):'0';
 const b=state==='S0'?'-':completed?String(500+i*451):'0';
 const orig=incident?'192.0.2.9':['192.0.2.12','192.0.2.12','192.0.2.33','192.0.2.45','2001:db8:1::12'][i%5];
 const dest=incident?['198.51.100.40','198.51.100.41','198.51.100.40'][i%3]:port===443?'203.0.113.8':port===53?'198.51.100.53':proto==='icmp'?'2001:db8:2::7':'198.51.100.40';
 const op=completed?4+(i%20):1+(i%3),rp=state==='S0'?0:completed?6+(i%24):1;
 const history=state==='SF'?(proto==='tcp'?'ShADadFf':'Dd'):state==='S0'?'S':state==='REJ'?'Sr':state==='RSTO'?'ShAr':state==='OTH'?'Dd':'ShA';
 rows.push([(1798535400+i*13.171).toFixed(6),'Cdemo'+String(i).padStart(6,'0'),orig,proto==='icmp'?8:49152+i,dest,port,proto,app,duration,a,b,state,'T','F',i%37===0?128:0,history,op,a==='-'?op*40:Number(a)+op*40,rp,b==='-'?0:Number(b)+rp*40].join('\t'));
}
const output=[...header,...rows.slice(0,127),'registro-corrupto-deliberado',...rows.slice(127),'#close\t2026-12-29-10-00-00',''].join('\n');
writeFileSync(new URL('../docs/examples/zeek-conn-dashboard-demo.log',import.meta.url), output);
