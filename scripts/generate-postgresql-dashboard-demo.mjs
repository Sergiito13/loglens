import { writeFileSync } from 'node:fs';
const rows = [];
const databases = ['orders', 'inventory', 'billing', 'analytics'];
const base = Date.parse('2026-12-27T09:00:00Z');
const counts = new Map();
function add(minute, database, severity, code, message, fields = {}) {
  const pid = 5100 + databases.indexOf(database);
  const number = (counts.get(pid) ?? 0) + 1;
  counts.set(pid, number);
  rows.push({ timestamp: new Date(base + minute * 60000 + number).toISOString().replace('T', ' ').replace('Z', ' UTC'),
    session_id: '69510000.' + pid.toString(16), line_num: number, pid, dbname: database, user: 'app_demo',
    application_name: 'loglens-demo', backend_type: 'client backend', error_severity: severity, state_code: code, message, ...fields });
}
for (let minute = 0; minute < 120; minute++) {
  for (let i = 0; i < 4; i++) {
    const db = databases[i];
    add(minute, db, 'LOG', '00000', 'statement: SELECT 1');
    if ((minute + i) % 4 === 0) add(minute, db, 'LOG', '00000', 'duration: ' + (18 + ((minute * 17 + i * 31) % 150)).toFixed(3) + ' ms  statement: SELECT id FROM ' + db + ' WHERE active = true');
  }
  if (minute >= 30 && minute <= 40) for (let i = 0; i < 4; i++) add(minute, 'orders', 'ERROR', '23505', 'duplicate key value violates unique constraint "orders_pkey"', {detail:'Key (id)=(101) already exists.'});
  if (minute >= 66 && minute <= 73) for (let i = 0; i < 3; i++) add(minute, 'billing', 'ERROR', '40P01', 'deadlock detected');
  if (minute >= 95 && minute <= 98) {
    add(minute, 'inventory', 'ERROR', '57014', 'canceling statement due to statement timeout');
    add(minute, 'analytics', 'FATAL', '53300', 'too many connections for role "app_demo"');
  }
  if (minute % 7 === 0) add(minute, 'inventory', 'WARNING', '01000', 'there is already a transaction in progress');
  if (minute % 19 === 0) add(minute, 'analytics', 'ERROR', '42P01', 'relation "archived_orders" does not exist');
  if (minute >= 60 && minute <= 72 && minute % 2 === 0) add(minute, 'billing', 'LOG', '00000',
    'duration: ' + (2700 + minute * 19).toFixed(3) + ' ms  execute report_totals: SELECT customer_id, sum(total) FROM invoices GROUP BY customer_id');
}
writeFileSync(process.argv[2] ?? 'docs/examples/postgresql-dashboard-demo.json', rows.map(row=>JSON.stringify(row)).join('\n') + '\n');
console.log(rows.length + ' synthetic records');