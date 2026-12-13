import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const start = Date.UTC(2026, 11, 13, 8);
const probe = 'LOGLENS_MYSQL_EOF_PROBE';
const examples = {
  system: ['System', 'MY-013576', 'InnoDB', 'InnoDB initialization has started.'],
  ready: ['System', 'MY-010931', 'Server', 'mysqld: ready for connections. Version: 8.4.13  socket: /var/run/mysqld/mysqld.sock  port: 3306'],
  warn: ['Warning', 'MY-010068', 'Server', 'CA certificate ca.pem is self signed.'],
  engine: ['Note', 'MY-012366', 'InnoDB', 'Using Linux native AIO'],
  note: ['Note', 'MY-010747', 'Server', "Plugin 'FEDERATED' is disabled."],
  bind: ['Error', 'MY-010262', 'Server', "Can't start server: Bind on TCP/IP port: Address already in use"],
  abort: ['Error', 'MY-010119', 'Server', 'Aborting'],
};

function eventAt(i, events) {
  const cycle = i % 2000;
  if (i === events - 1) return [...examples.abort.slice(0, 3), 'Aborting — ' + probe];
  if (cycle === 0) return examples.system;
  if (cycle === 1) return examples.ready;
  if (cycle === 2 || i % 193 === 16) return examples.warn;
  if (i % 271 === 12 || (cycle >= 1400 && cycle < 1480 && cycle % 4 === 0)) return examples.bind;
  if (i % 293 === 15) return examples.abort;
  if (i % 83 === 17) return [...examples.engine.slice(0, 3), 'Using Linux native AIO — instancia de ejemplo'];
  return i % 3 === 0 ? examples.engine : examples.note;
}

async function generate(dir, size, events, windows) {
  const name = 'mysql-error-sintetico-' + size + '.err';
  const file = await open(join(dir, name), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const counts = { name, events, lines: 0, bytes: 0, invalid: 0, levels: {}, anchor: 0, probe };
  let batch = windows ? '\uFEFF' : '';
  try {
    for (let i = 0; i < events; i++) {
      if (i === 70) {
        batch += newline + 'registro de prueba deliberadamente truncado [MY-' + newline;
        counts.lines += 2;
        counts.invalid++;
      }
      const last = i === events - 1;
      const [level, code, subsystem, message] = eventAt(i, events);
      const offset = windows && i % 2 !== 0;
      const time = new Date(start + i * 331 + (offset ? 3600_000 : 0)).toISOString();
      const stamp = time.slice(0, -1) + String(i % 1000).padStart(3, '0') + (offset ? '+01:00' : 'Z');
      const thread = subsystem === 'InnoDB' ? 1 + i % 8 : 0;
      batch += stamp + ' ' + thread + ' [' + level + '] [' + code + '] [' + subsystem + '] ' + message + (last ? '' : newline);
      counts.lines++;
      if (last) counts.anchor = counts.lines;
      counts.levels[level] = (counts.levels[level] ?? 0) + 1;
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

if (process.argv.length !== 3) throw new Error('Usage: node scripts/generate-mysql-fixtures.mjs <new output directory>');
const dir = resolve(process.argv[2]);
// Refuse to overwrite any existing folder, including directories with real logs.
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
