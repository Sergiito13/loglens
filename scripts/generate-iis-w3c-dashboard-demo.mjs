import fs from 'node:fs';
const base=Date.parse('2026-12-27T06:00:00Z');
const rows=['#Software: Microsoft Internet Information Services 10.0','#Version: 1.0','#Fields: date time cs-method cs-uri-stem cs-uri-query sc-status sc-substatus sc-win32-status time-taken'];
const routes=['/','/api/orders','/assets/main.css','/health','/reports/export','/account','/images/banner.svg'];
for(let i=0;i<270;i++){
 const dt=new Date(base+i*26000).toISOString(), incident=(i>=42&&i<59)||(i>=130&&i<155)||(i>=220&&i<230);
 const route=incident?(i<90?'/assets/main.css':i<190?'/api/orders':'/reports/export'):routes[i%routes.length];
 const status=incident?(i<90?404:i<190?503:500):i%23===0?304:200;
 const sub=incident?(i<90?3:i<190?2:0):0;
 const win=i%17===0?64:i%31===0?1236:incident&&i>130&&i<155?995:0;
 const duration=route==='/reports/export'?800+(i%13)*160:route==='/api/orders'?120+(i%11)*40:8+i%28;
 rows.push([dt.slice(0,10),dt.slice(11,19),i%7===0?'POST':'GET',route,'-',status,sub,win,duration].join(' '));
}
rows.push('malformed synthetic line');
fs.writeFileSync(process.argv[2],rows.join('\n')+'\n');