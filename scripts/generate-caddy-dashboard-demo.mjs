import { writeFileSync } from 'node:fs';
const output = process.argv[2] ?? 'docs/examples/caddy-dashboard-demo.ndjson';
const start = Date.UTC(2026, 11, 27, 8, 0, 0) / 1000;
const sites = ['api.example', 'shop.example', 'portal.example', 'static.example'];
const routes = [['/api/orders', '/api/products', '/api/auth'], ['/checkout', '/catalog', '/cart'],
  ['/login', '/dashboard', '/settings'], ['/assets/main.css', '/assets/app.js', '/images/logo.png']];
const rows = [];
for (let i = 0; i < 960; i++) {
  const hostIndex = (i * 13 + Math.floor(i / 11)) % 4;
  const host = sites[hostIndex];
  const uri = routes[hostIndex][(i + Math.floor(i / 4)) % 3];
  const databaseIncident = i >= 210 && i < 290 && hostIndex === 0;
  const paymentIncident = i >= 620 && i < 700 && hostIndex === 1;
  const failure = databaseIncident || paymentIncident;
  const status = failure ? (i % 3 === 0 ? 502 : 503) : i % 23 === 0 ? 404 : i % 37 === 0 ? 401 : i % 17 === 0 ? 304 : 200;
  const duration = failure ? (1200 + (i % 23) * 137) / 1000 : (12 + (i % 37) * 9 + (hostIndex === 1 ? 180 : 0)) / 1000;
  rows.push(JSON.stringify({ level: 'info', logger: 'http.log.access.log0', ts: start + i * 45,
    msg: 'handled request', request: { host, method: uri === '/checkout' ? 'POST' : 'GET', uri },
    status, duration, size: status >= 400 ? 140 : 386 + i % 2400 }));
}
writeFileSync(output, rows.join('\n') + '\n');
console.log(rows.length + ' synthetic access records: ' + output);