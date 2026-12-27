import { writeFileSync } from 'node:fs';
const rows = [];
const patterns = [
  ['proxy_fcgi', 'error', 'AH01079: failed to make connection to backend: localhost'],
  ['proxy_fcgi', 'error', 'AH01071: Got error Primary script unknown'],
  ['proxy', 'error', 'AH00957: HTTP: attempt to connect to 127.0.0.1:8080 failed'],
  ['authz_core', 'error', 'AH01630: client denied by server configuration: /srv/www/private'],
  ['ssl', 'warn', 'AH01909: certificate does NOT include an ID which matches the server name'],
  ['mpm_event', 'notice', 'AH00489: Apache configured -- resuming normal operations'],
  ['core', 'info', 'AH00128: File does not exist: /srv/www/favicon.ico'],
  ['mpm_event', 'crit', 'AH00485: scoreboard is full, not at MaxRequestWorkers'],
  ['core', 'error', 'AH00126: Invalid URI in request'],
  ['rewrite', 'warn', 'rewrite rule skipped: empty target'],
];
for (let hour=0; hour<24; hour++) {
  for (let n=0; n<22+(hour===9?120:hour===17?56:0); n++) {
    const incident = hour===9 || hour===17;
    const pool = incident ? [0,0,1,2,7,3,4,5,8,6] : [5,6,6,5,4,9,3,8,5,6];
    const [module,level,message]=patterns[pool[(n*7+hour)%pool.length]];
    const clock = [hour, Math.floor(n*59/(22+(hour===9?120:hour===17?56:0))), n%60].map(x=>String(x).padStart(2,'0')).join(':');
    rows.push('[Sun Dec 27 '+clock+'.123456 2026] ['+module+':'+level+'] [pid '+(3100+n%5)+':tid '+(84000+n%12)+'] '+message);
  }
}
writeFileSync(new URL('../docs/examples/apache-dashboard-demo.log', import.meta.url), rows.join('\n')+'\n');
