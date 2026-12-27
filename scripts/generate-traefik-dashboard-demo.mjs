import fs from 'node:fs';
const base=Date.parse('2026-12-27T06:00:00Z'),rows=[];
const services=['web@docker','orders@docker','media@docker','auth@docker','admin@internal'];
for(let i=0;i<280;i++){
 const j=i%services.length,incident=(i>=42&&i<61)||(i>=134&&i<160)||(i>=220&&i<230);
 const service=incident?(i<90?'orders@docker':i<190?'media@docker':'auth@docker'):services[j];
 const route=incident?(i<90?'/api/orders':i<190?'/media/render':'/session'):(['/','/api/orders','/media/render','/session','/dashboard'])[j];
 const downstream=incident?(i%4===0?504:502):i%25===0?404:i%13===0?304:200;
 const origin=incident?(i%7===0?0:i%11===0?undefined:i%5===0?200:502):j===4?0:i%51===0?undefined:downstream;
 const duration=(service==='media@docker'?180+i%19*95:service==='orders@docker'?65+i%15*30:12+i%13)*1e6;
 rows.push(JSON.stringify({StartUTC:new Date(base+i*26000).toISOString(),RequestMethod:'GET',RequestPath:route,DownstreamStatus:downstream,OriginStatus:origin,Duration:duration,OriginDuration:origin?Math.floor(duration*.8):undefined,RouterName:service.replace('@docker','-https@docker'),ServiceName:service,RetryAttempts:incident?i%3:0}));
}
rows.push('{malformed');
fs.writeFileSync(process.argv[2],rows.join('\n')+'\n');