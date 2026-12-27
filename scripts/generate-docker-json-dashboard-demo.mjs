import { writeFileSync } from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T09:00:00Z');
const standard=['INFO readiness endpoint returned 200','INFO request completed in 18ms','INFO background job processed 4 records','INFO cache refreshed','INFO worker heartbeat'];
const diagnostics=['database connection attempt failed; retry scheduled','upstream connection closed before response','WARNING pool acquisition took 1800 ms','health probe did not respond within timeout','diagnostic: trace enabled for connection recovery'];
let sequence=0;
for(let minute=0;minute<55;minute++){
 const incident=minute>=22&&minute<=27;
 const burst=minute>=39&&minute<=42;
 const count=incident?32:burst?24:8+(minute%5);
 for(let i=0;i<count;i++){
  const err=(incident&&i%3!==0)||(burst&&i%4===0)||(i===3&&minute%9===0);
  const message=err?diagnostics[(i+minute)%diagnostics.length]:standard[(i+minute)%standard.length];
  const text=err&&i%11===0?message+'\n  at ConnectionPool.acquire (pool.js:42)\n  at requestHandler (server.js:18)':message;
  const log=text+(sequence++%57===0?'':'\n');
  const timestamp=new Date(base+minute*60000+i*1200).toISOString().replace(/\.\d{3}Z$/u,'.123456789Z');
  rows.push(JSON.stringify({log,stream:err?'stderr':'stdout',time:timestamp}));
 }
}
writeFileSync(new URL('../docs/examples/docker-json-dashboard-demo.ndjson',import.meta.url),rows.join('\n')+'\n');
