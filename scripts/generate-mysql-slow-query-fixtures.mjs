import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const time = '# Time: 2026-12-17T10:00:31.123456Z';
const user = '# User@Host: app[app] @ localhost [::1]  Id: ';
const setup = 'SET timestamp=1797501630;';
const probe = 'LOGLENS_MYSQL_SLOW_EOF';
const banner = [
  '/usr/sbin/mysqld, Version: 8.4.0 (MySQL Community Server - GPL). started with:',
  'Tcp port: 3306  Unix socket: /tmp/mysql.sock',
  'Time                 Id Command    Argument',
];

function metricTime(us) {
  return Math.floor(us / 1_000_000) + '.' + String(us % 1_000_000).padStart(6, '0');
}

async function generate(dir, name, events, windows) {
  const file = await open(join(dir, name), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const stats = { name, events, statements: 0, admins: 0, invalidLines: 0, parsedLines: 0,
    physicalLines: 0, bytes: 0, bannerLines: 3, lastLine: 0, lastByte: 0, probe };
  let totalUs = 0n, rows = 0n;
  let batch = (windows ? '\uFEFF' : '') + banner.join(newline) + newline;
  stats.physicalLines += banner.length;

  try {
    for (let i = 0; i < events; i++) {
      const last = i === events - 1;
      if (i === 70 || last) {
        const damaged = i === 70
          ? [time, user + 42, '# Query_time: corrupt', setup, 'SELECT broken;']
          : [time, user + 42];
        batch += damaged.join(newline) + newline;
        stats.invalidLines += damaged.length;
        stats.physicalLines += damaged.length;
      }
      if (last) {
        stats.lastLine = stats.physicalLines + 1;
        stats.lastByte = stats.bytes + Buffer.byteLength(batch, 'utf8');
      }
      const admin = !last && i % 97 === 0;
      const duration = last ? 12_345_678 : i % 3 === 0 ? 800_000 : 100_000;
      const scanned = admin ? 0 : i % 3 === 0 ? 4242 : 2;
      if (admin) stats.admins++;
      else { stats.statements++; totalUs += BigInt(duration); rows += BigInt(scanned); }
      const metrics = '# Query_time: ' + metricTime(duration) + ' Lock_time: 0.000002 Rows_sent: 1 Rows_examined: ' + scanned;
      const sql = last ? "SELECT '" + probe + "' FROM audit_tail;"
        : admin ? '# administrator command: Quit;'
          : i === 2 ? "SELECT 'café 🌋',\n\n  2;"
            : i === 3 ? "SELECT '" + 'x'.repeat(10_000) + "';"
              : i % 3 === 0 ? 'SELECT id FROM invoices WHERE id = ' + i + ';'
                : 'SELECT id FROM events WHERE id = ' + i + ';';
      const lines = [time, user + (last ? 99 : i % 12 + 1), metrics, setup, ...sql.split('\n')];
      batch += lines.join(newline) + (last ? '' : newline);
      stats.physicalLines += lines.length;
      stats.parsedLines += lines.filter((line) => line.trim()).length;
      if (batch.length >= 512 * 1024 || last) {
        await file.writeFile(batch, 'utf8');
        stats.bytes += Buffer.byteLength(batch, 'utf8');
        batch = '';
      }
    }
  } finally { await file.close(); }

  return { ...stats, totalUs: totalUs.toString(), rowsExamined: rows.toString() };
}

if (process.argv.length !== 3) throw new Error('Uso: node scripts/generate-mysql-slow-query-fixtures.mjs <directorio nuevo>');
const dir = resolve(process.argv[2]);
await mkdir(dir);
const logs = [];
for (const [name, count, windows] of [
  ['mysql-slow-small.log', 200, false],
  ['mysql-slow-medium.txt', 15_000, true],
  ['mysql-slow-million.log', 1_000_000, true],
]) {
  const stats = await generate(dir, name, count, windows);
  logs.push(stats);
  console.log(JSON.stringify(stats));
}
await writeFile(join(dir, 'manifest.json'), JSON.stringify({ synthetic: true, logs }, null, 2) + '\n', { flag: 'wx' });
