import { writeFileSync } from 'node:fs';
const scripts=['/srv/demo/public/index.php','/srv/demo/public/catalog.php','/srv/demo/worker.php','/srv/demo/public/checkout.php'];
const firstFrames=[['PDOStatement->execute','/srv/demo/src/CatalogRepository.php',42],['curl_exec','/srv/demo/src/PaymentClient.php',113],['file_get_contents','/srv/demo/src/ConfigLoader.php',27],['usleep','/srv/demo/src/QueueWorker.php',67]];
const lines=[];let frames=0,failed=0,noFrames=0,partial=0;
for(let i=0;i<220;i++){
 const date=new Date(Date.UTC(2026,11,27,8,i*17));
 const stamp=date.toISOString().slice(8,10)+'-Dec-2026 '+date.toISOString().slice(11,19);
 const pool=i%7===0?'workers':i%5===0?'api':'www';
 const script=scripts[i%3===0?0:i%scripts.length];
 lines.push('['+stamp+'] [pool '+pool+'] pid '+(1200+i%20),'script_filename = '+script);
 const fail=i%19===0,empty=fail&&i%2===0;
 if(!empty){
   const [fn,file,line]=firstFrames[i%3===0?0:i%firstFrames.length];
   lines.push('[0x00007f0000001234] '+fn+'() '+file+':'+line,'[0x00007f0000001224] handle() '+script+':18');
   frames+=2;
   if(i%4===0){lines.push('[0x00007f0000001214] run() /srv/demo/src/Kernel.php:21');frames++;}
 }
 if(fail){lines.push('+++ dump failed');failed++;if(empty)noFrames++;else partial++;}
 if(i===51)lines.push('malformed synthetic record');
 lines.push('');
}
writeFileSync(new URL('../docs/examples/php-fpm-slow-dashboard-demo.log',import.meta.url),lines.join('\n'));
console.log(JSON.stringify({events:220,frames,failed,noFrames,partial,physicalLines:lines.length-1}));
