import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const probe = 'LOGLENS_FPM_EOF_PROBE';

async function generate(dir, name, events, windows) {
  const file = await open(join(dir, name), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const stats = { name, events, frames: 0, dumpFailures: 0, lines: 0, nonEmptyLines: 0, bytes: 0, invalidLines: 0, lastLine: 0, lastByte: 0, probe };
  let batch = windows ? '\ufeff' : '';
  try {
    for (let i = 0; i < events; i++) {
      const last = i === events - 1;
      if (i === 70 || (i > 0 && i % 200_000 === 0) || last) {
        batch += 'synthetic malformed line' + newline;
        stats.lines++; stats.nonEmptyLines++; stats.invalidLines++;
      }
      if (last) {
        stats.lastLine = stats.lines + 1;
        stats.lastByte = stats.bytes + Buffer.byteLength(batch, 'utf8');
      }
      const failed = !last && i % 59 === 0;
      const scripts = i % 3 === 0 ? 'worker' : 'index';
      const pool = scripts === 'worker' ? 'jobs' : 'web';
      const hour = String(i % 24).padStart(2, '0');
      const block = [
        '[18-Dec-2026 ' + hour + ':15:00' + (windows ? '.125001' : '') + '] [pool ' + pool + '] pid 42',
        'script_filename = /srv/demo/' + scripts + '.php',
        failed ? '+++ dump failed' : '[0x00007f3100001000] ' + (last ? probe : 'execute') + '() /srv/démo/Tasks.php:42',
      ];
      if (failed) stats.dumpFailures++; else stats.frames++;
      batch += block.join(newline);
      stats.lines += block.length;
      stats.nonEmptyLines += block.length;
      if (!last) { batch += newline + newline; stats.lines++; }
      if (batch.length >= 512 * 1024 || last) {
        await file.writeFile(batch, 'utf8');
        stats.bytes += Buffer.byteLength(batch, 'utf8');
        batch = '';
      }
    }
  } finally { await file.close(); }
  return stats;
}

if (process.argv.length !== 3) throw new Error('Uso: node scripts/generate-php-fpm-slow-fixtures.mjs <directorio nuevo>');
const dir = resolve(process.argv[2]);
await mkdir(dir);
const logs = [];
for (const [name, events, windows] of [
  ['php-fpm-small.log', 200, false], ['php-fpm.log.slow', 15_000, true], ['php-fpm-million.slowlog', 1_000_000, true],
]) {
  const stats = await generate(dir, name, events, windows);
  logs.push(stats);
  console.log(JSON.stringify(stats));
}
await writeFile(join(dir, 'manifest.json'), JSON.stringify({ synthetic: true, logs }, null, 2) + '\n', { flag: 'wx' });
