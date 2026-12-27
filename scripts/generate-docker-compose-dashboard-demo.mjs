import {writeFileSync} from 'node:fs';
const rows=[];
for(let i=0;i<260;i++){
  const t=new Date(Date.UTC(2026,11,27,9,0,i*12)).toISOString();
  const names=['web-1','api-1','db-1','cache-1','worker-1'];
  const name=names[i%names.length];
  const msg={'web-1':'GET /health 200','api-1':'request completed','db-1':'checkpoint complete','cache-1':'Background saving terminated with success','worker-1':'Job completed'}[name];
  rows.push(name+' | '+t+' '+msg);
  if(i>=100&&i<148&&i%2===0){
    rows.push('api-1 | '+t+' Connection to database timed out; retry scheduled','worker-1 | '+t+' Job delayed, waiting for database','db-1 | '+t+' connection received');
  }
  if(i%31===0)rows.push('web-1 | '+t+' GET /orders 200');
  if(i===170)rows.push('unrecognized demo line');
}
writeFileSync(process.argv[2]??'docs/examples/docker-compose-dashboard-demo.log',rows.join('\n')+'\n');