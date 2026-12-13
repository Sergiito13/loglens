import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const start = Date.UTC(2026, 11, 12, 8);
const probe = 'LOGLENS_POSTGRESQL_EOF_PROBE';
const apps = ['checkout', 'warehouse', 'billing', 'reporting'];
const databases = ['orders', 'inventory', 'invoices', 'analytics'];
const failures = [
  ['23505', 'duplicate key value violates unique constraint "orders_pkey"', 'Key (id)=(42) already exists.', 'INSERT INTO orders (id)\nVALUES (42)'],
  ['23503', 'insert or update on table "shipments" violates foreign key constraint "shipments_order_id_fkey"', 'Key (order_id)=(42) is not present in table "orders".', 'INSERT INTO shipments (order_id) VALUES (42)'],
  ['40P01', 'deadlock detected', 'Process 1200 waits for ShareLock on transaction 551; blocked by process 1201.', 'UPDATE stock SET reserved = reserved + 1 WHERE id = 42'],
  ['55P03', 'canceling statement due to lock timeout', undefined, 'UPDATE orders SET status = \'ready\' WHERE id = 42'],
  ['57014', 'canceling statement due to statement timeout', undefined, 'SELECT count(*) FROM invoices'],
];

async function generate(dir, size, events, windows) {
  const name = 'postgresql-jsonlog-sintetico-' + size + '.json';
  const file = await open(join(dir, name), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const counts = { name, events, lines: 0, bytes: 0, invalid: 0, levels: {}, timedStatements: 0, slowestLine: 0, anchor: 0, probe };
  let batch = windows ? '\uFEFF' : '';
  try {
    for (let i = 0; i < events; i++) {
      if (i === 70) {
        batch += newline + '{"timestamp":' + newline;
        counts.lines += 2;
        counts.invalid++;
      }
      const last = i === events - 1;
      const worker = i % 64;
      const dt = new Date(start + i * 331).toISOString();
      const entry = {
        timestamp: dt.slice(0, -1).replace('T', ' ') + ' UTC',
        pid: 1200 + worker, session_id: (start / 1000).toString(16) + '.' + (1200 + worker).toString(16),
        line_num: 1 + Math.floor(i / 64), error_severity: 'LOG', state_code: '00000',
        message: 'connection authorized: user=app_service database=' + databases[worker % 4],
        user: 'app_service', dbname: databases[worker % 4], application_name: apps[worker % 4],
        remote_host: '192.0.2.' + (10 + worker), remote_port: 48000 + worker,
        backend_type: 'client backend',
      };
      if (last || i % 137 === 11 || (i % 8000 >= 4200 && i % 8000 < 4500 && i % 7 === 0)) {
        const [code, message, detail, statement] = failures[last ? 0 : Math.floor(i / 31) % failures.length];
        Object.assign(entry, { error_severity: 'ERROR', state_code: code, message, detail, statement });
        if (last) {
          entry.statement += '\n-- ' + probe;
          counts.anchor = counts.lines + 1;
        }
      } else if (i === events - 2 || i % 73 === 7) {
        const slow = i === events - 2;
        const ms = slow ? '4321.789' : (250 + i % 903).toFixed(3);
        entry.message = 'duration: ' + ms + ' ms  statement: SELECT id FROM orders WHERE status = \'pending\'';
        counts.timedStatements++;
        if (slow) counts.slowestLine = counts.lines + 1;
      } else if (i % 307 === 22) {
        Object.assign(entry, { error_severity: 'WARNING', state_code: '25P01', message: 'there is no transaction in progress' });
      } else if (i % 1811 === 28) {
        Object.assign(entry, { error_severity: 'FATAL', state_code: '53300', message: 'sorry, too many clients already' });
      }
      counts.levels[entry.error_severity] = (counts.levels[entry.error_severity] ?? 0) + 1;
      batch += JSON.stringify(entry) + (last ? '' : newline);
      counts.lines++;
      if (batch.length >= 512 * 1024 || last) {
        await file.writeFile(batch, 'utf8');
        counts.bytes += Buffer.byteLength(batch, 'utf8');
        batch = '';
      }
    }
  } finally {
    await file.close();
  }
  return counts;
}

if (process.argv.length !== 3) throw new Error('Usage: node scripts/generate-postgresql-fixtures.mjs <new output directory>');
const dir = resolve(process.argv[2]);
// Require a fresh directory, so an existing fixture or real log is never overwritten.
await mkdir(dir);
const logs = [];
for (const [size, events, windows] of [
  ['corto', 200, false], ['intermedio', 15_000, true], ['carga', 1_000_000, false],
]) {
  const stats = await generate(dir, size, events, windows);
  logs.push(stats);
  console.log(JSON.stringify(stats));
}
await writeFile(join(dir, 'manifest.json'), JSON.stringify({ synthetic: true, logs }, null, 2) + '\n', { flag: 'wx' });
