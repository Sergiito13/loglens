import { writeFileSync } from 'node:fs';
const rows = [];
for (let i=0;i<320;i++) {
  const host = ['shop.example','api.example','static.example','account.example'][i%4];
  const incident = i>=128 && i<224;
  let edge=200, origin=200, cache='dynamic';
  if(host==='static.example') {cache=i%10===2?'miss':'hit';origin=cache==='hit'?0:200;}
  if(i%17===0){edge=403;origin=0;cache='none';}
  if(incident && host==='api.example'){edge=i%8===1?524:502;origin=edge===524?0:503;cache='miss';}
  if(incident && host==='shop.example' && i%8===0){edge=503;origin=503;cache='bypass';}
  if(i%23===0){edge=522;origin=0;cache='miss';}
  const record={EdgeStartTimestamp:new Date(Date.UTC(2026,11,27,9,0,i*12)).toISOString(),RayID:(0x12340000n+BigInt(i)).toString(16).padStart(16,'0'),ClientRequestHost:host,
    ClientRequestMethod:i%7===0?'POST':'GET',ClientRequestURI:host==='static.example'?'/assets/banner.webp':host==='api.example'?'/v1/orders':host==='account.example'?'/session':'/checkout',EdgeResponseStatus:edge,OriginResponseStatus:origin,CacheCacheStatus:cache};
  if(i%47===0)delete record.OriginResponseStatus;
  if(i%61===0)delete record.CacheCacheStatus;
  rows.push(JSON.stringify(record));
}
rows.splice(170,0,'invalid demo line');
writeFileSync(process.argv[2]??'docs/examples/cloudflare-http-dashboard-demo.log',rows.join('\n')+'\n');