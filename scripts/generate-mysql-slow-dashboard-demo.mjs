import { writeFileSync } from 'node:fs';
const rows = [];
const start = Date.parse('2026-12-27T09:00:00Z');
const patterns = [
  ['store', i => 'SELECT id, total FROM orders WHERE customer_id = '+i+' ORDER BY created_at DESC;', 1.3, 0.0007, 72000, 25, 82],
  ['reporting', i => 'SELECT customer_id, SUM(total) FROM orders WHERE created_at > \'2026-12-'+String(i%28+1).padStart(2,'0')+'\' GROUP BY customer_id;', 7.5, 0.003, 830000, 480, 32],
  ['store', i => 'UPDATE inventory SET stock = stock - 1 WHERE product_id = '+i+';', 3.2, 1.8, 1, 0, 41],
  ['reporting', i => 'SELECT id FROM product_events WHERE product_id = '+i+' ORDER BY recorded_at DESC;', 0.6, 0.0002, 186000, 40, 64],
  ['store', i => 'SELECT sku FROM products WHERE is_active = 1 AND category_id = '+i+';', 0.42, 0.0001, 17500, 22, 97],
  ['analytics', i => 'SELECT COUNT(*) FROM session_events WHERE session_id = '+i+';', 14.5, 0.001, 3100000, 1, 9],
  ['store', i => 'DELETE FROM checkout_tokens WHERE expires_at < '+i+';', 2.8, 0.35, 5100, 0, 22],
];
let k=0;
for (const [db,sql,base,lock,examined,sent,count] of patterns) {
  for (let i=0;i<count;i++) {
    const ms=start+k++*29000;
    const time=new Date(ms).toISOString().replace('.000Z','.000000Z');
    const duration=(base*(0.7+(i%11)*0.07)+(i===5&&base>7?13:0)).toFixed(6);
    rows.push('# Time: '+time,'# User@Host: app[app] @ localhost [::1]  Id: '+(420+i%12),
      '# Query_time: '+duration+' Lock_time: '+(lock*(0.2+i%4*0.2)).toFixed(6)+' Rows_sent: '+sent+' Rows_examined: '+(examined+Math.round(examined*(i%7)*0.03)),
      'use '+db+';','SET timestamp='+Math.floor(ms/1000)+';',sql(i+1));
  }
}
writeFileSync(new URL('../docs/examples/mysql-slow-dashboard-demo.log',import.meta.url),rows.join('\n')+'\n');
