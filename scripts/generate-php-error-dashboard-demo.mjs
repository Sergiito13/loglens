import { writeFileSync } from 'node:fs';
const locations=[['/srv/demo/src/OrderService.php',42],['/srv/demo/src/PaymentClient.php',113],['/srv/demo/src/Catalog.php',27],['/srv/demo/public/index.php',18],['/srv/demo/src/Legacy.php',67]];
const lines=[];
const levelCounts={};let traces=0,undated=0;
for(let i=0;i<240;i++){
 const level=i%37===0?'Parse error':i%8===0?'Fatal error':i%11===0?'Warning':i%13===0?'Deprecated':i%19===0?'Strict Standards':'Notice';
 const error=level==='Parse error'||level==='Fatal error';
 const [file,sourceLine]=error&&i%2===0?locations[0]:locations[i%locations.length];
 const date=new Date(Date.UTC(2026,11,27,8,i*2));
 const zone=i%17===0?'Europe/Madrid':'UTC';
 const stamp='[27-Dec-2026 '+date.toISOString().slice(11,19)+' '+zone+']';
 const message=level==='Fatal error'?'Uncaught TypeError: Synthetic argument mismatch':level==='Parse error'?'syntax error, unexpected token':level==='Warning'?'Undefined array key "demo"':level==='Deprecated'?'Creation of dynamic property DemoClass::$sample is deprecated':'Synthetic diagnostic';
 const location=i%47===0&&!error?'':level==='Fatal error'?' in '+file+':'+sourceLine:' in '+file+' on line '+sourceLine;
 lines.push(stamp+' PHP '+level+': '+message+location);
 if(level==='Fatal error'&&i%16===0){lines.push('Stack trace:','#0 /srv/demo/public/index.php(18): DemoService->run()','#1 {main}','  thrown in '+file+' on line '+sourceLine);traces++;}
 if(i===51)lines.push('malformed synthetic record');
 levelCounts[level]=(levelCounts[level]??0)+1;if(zone!=='UTC')undated++;
}
writeFileSync(new URL('../docs/examples/php-error-dashboard-demo.log',import.meta.url),lines.join('\n')+'\n');
console.log(JSON.stringify({levelCounts,traces,undated,lines:lines.length}));
