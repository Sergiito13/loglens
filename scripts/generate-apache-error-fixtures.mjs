import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const stamp = '[Thu Dec 17 10:11:12.123456 2026] ';
const probe = 'LOGLENS_APACHE_EOF_MARKER';

async function generate(dir, name, events, windows) {
  const file = await open(join(dir, name), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const stats = { name, events, physicalLines: 0, bytes: 0, invalidLines: 0, failures: 0,
    warnings: 0, lastLine: 0, lastByte: 0, probe };
  let batch = windows ? '\uFEFF' : '';
  try {
    for (let i = 0; i < events; i++) {
      const last = i === events - 1;
      if (i === 70 || (i > 0 && i % 200_000 === 0) || last) {
        batch += 'synthetic malformed line' + newline;
        stats.invalidLines++;
        stats.physicalLines++;
      }
      if (last) {
        stats.lastLine = stats.physicalLines + 1;
        stats.lastByte = stats.bytes + Buffer.byteLength(batch, 'utf8');
      }
      if (last || i % 97 === 0) {
        stats.failures++;
        batch += stamp + (last
          ? '[proxy_fcgi:crit] [pid 42:tid 9007199254740993] (111)Connection refused: [remote 2001:db8::1:4123] AH01071: ' + probe
          : '[authz_core:error] [pid 42] [client 192.0.2.1:4123] AH01630: acceso denegado ñ');
      } else if (i % 53 === 0) {
        stats.warnings++;
        batch += stamp + '[proxy:warn] [pid 42] synthetic warning';
      } else {
        batch += stamp + '[mpm_event:info] [pid 42] synthetic café';
      }
      stats.physicalLines++;
      if (!last) batch += newline;
      if (batch.length >= 512 * 1024 || last) {
        await file.writeFile(batch, 'utf8');
        stats.bytes += Buffer.byteLength(batch, 'utf8');
        batch = '';
      }
    }
  } finally { await file.close(); }
  return stats;
}

if (process.argv.length !== 3) throw new Error('Uso: node scripts/generate-apache-error-fixtures.mjs <directorio nuevo>');
const dir = resolve(process.argv[2]);
await mkdir(dir);
const logs = [];
for (const [name, events, windows] of [
  ['apache-small.log', 200, false], ['error_log', 15_000, true], ['apache-million.log', 1_000_000, true],
]) {
  const stats = await generate(dir, name, events, windows);
  logs.push(stats);
  console.log(JSON.stringify(stats));
}
await writeFile(join(dir, 'manifest.json'), JSON.stringify({ synthetic: true, logs }, null, 2) + '\n', { flag: 'wx' });
