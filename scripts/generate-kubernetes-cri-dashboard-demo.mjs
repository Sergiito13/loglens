import {writeFileSync} from 'node:fs';
const rows=[];
for(let i=0;i<180;i++){
  const t=new Date(Date.UTC(2026,11,27,9,0,i*12)).toISOString();
  const stream=i%6===0?'stderr':'stdout';
  const burst=i>=60&&i<110;
  rows.push(t+' '+stream+' F '+(i===177?' ':'')+(stream==='stdout'?'request processed':'diagnostic refresh'));
  if(burst&&i%2===0){
    rows.push(t+' stdout P request context:',t+' stderr F waiting on upstream connection',t+' stdout F  retry scheduled');
  }
  if(i===90||i===140){rows.push(t+' stderr P unfinished diagnostic','unrecognized demo line');}
  if(i===176)rows.push(t+' stdout P response');
  if(i===177)rows.push(t+' stderr P interrupted diagnostic');
}
writeFileSync(process.argv[2]??'docs/examples/kubernetes-cri-dashboard-demo.log',rows.join('\n')+'\n');