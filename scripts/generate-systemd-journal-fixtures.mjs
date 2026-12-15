import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const start = 1_797_336_000_123_456n;
const bootIds = ['29ff28dbaa864c38afa6bf7d4f4ceef7', 'd7502132b6544fc4876ca73b0da6fce0'];
const services = ['systemd-networkd.service', 'backup.service', 'systemd-resolved.service', 'nginx.service'];
const probes = {
  ok: ['Link eth0 is up', 'Copia de seguridad completada ✓', 'Using degraded feature set UDP instead of TCP', 'Started nginx.service'],
  warn: ['DHCP lease renewal delayed', 'Copia aplazada: el destino está ocupado', 'DNS server temporarily unavailable', 'A worker exited and will be restarted'],
  error: ['Could not acquire DHCP lease: timeout', 'No se pudo crear el archivo: no queda espacio', 'Failed to send hostname reply: network unreachable', 'Failed to start nginx.service: exit status 1'],
};
const probe = 'LOGLENS_SYSTEMD_EOF_PROBE';

function makeRecord(index, total) {
  const last = index === total - 1;
  const bootIndex = index < Math.floor(total / 2) ? 0 : 1;
  const boot = bootIds[bootIndex];
  const serviceIndex = index % services.length;
  const unit = last ? 'journal-demo-finalizer.service' : services[serviceIndex];
  const priority = last ? '2' : index % 97 === 0 ? '3' : index % 43 === 0 ? '4'
    : index % 31 === 0 ? undefined : index % 17 === 0 ? '7' : '6';
  const date = start + BigInt(index) * 257_000n;
  const monotonic = 1_400_000n + BigInt(index - (bootIndex ? Math.floor(total / 2) : 0)) * 257_000n;
  const kind = priority === '3' ? 'error' : priority === '4' ? 'warn' : 'ok';
  const message = last ? probe : index === 120 ? [195, 40] : index === 131 ? null
    : index === 160 ? ['Output truncated by demo service', 'x'.repeat(10_000)] : probes[kind][serviceIndex];
  const cursor = 's=3def9130bbaf45d8a9839fde2c86be5b;i=' + (index + 1).toString(16)
    + ';b=' + boot + ';m=' + monotonic.toString(16) + ';t=' + date.toString(16) + ';x=1129bb98f240ab37';
  return {
    __CURSOR: cursor, __REALTIME_TIMESTAMP: String(date), __MONOTONIC_TIMESTAMP: String(monotonic),
    _BOOT_ID: boot, _HOSTNAME: 'journal-lab-' + (bootIndex + 1),
    _SYSTEMD_UNIT: unit, SYSLOG_IDENTIFIER: unit.slice(0, -8), _PID: String(800 + serviceIndex),
    _TRANSPORT: 'stdout', PRIORITY: priority, MESSAGE: message,
  };
}

async function generate(dir, name, events, windows) {
  const file = await open(join(dir, name), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const fixture = { name, events, lines: 0, bytes: 0, invalid: 0, levels: {},
    anchor: 0, offset: 0, boot: bootIds[1], service: 'journal-demo-finalizer.service', probe };
  const names = { '2': 'crit', '3': 'error', '4': 'warn', '6': 'info', '7': 'debug' };
  let batch = windows ? '\uFEFF' : '';
  try {
    for (let index = 0; index < events; index++) {
      if (index === 70) {
        batch += newline + '{"MESSAGE":' + newline;
        fixture.lines += 2;
        fixture.invalid++;
      }
      const last = index === events - 1;
      if (last) {
        batch += '{"broken":' + newline;
        fixture.lines++;
        fixture.invalid++;
        fixture.anchor = fixture.lines + 1;
        fixture.offset = fixture.bytes + Buffer.byteLength(batch, 'utf8');
      }
      const record = makeRecord(index, events);
      batch += JSON.stringify(record) + (last ? '' : newline);
      fixture.lines++;
      const level = names[record.PRIORITY] ?? 'unknown';
      fixture.levels[level] = (fixture.levels[level] ?? 0) + 1;
      if (batch.length >= 512 * 1024 || last) {
        await file.writeFile(batch, 'utf8');
        fixture.bytes += Buffer.byteLength(batch, 'utf8');
        batch = '';
      }
    }
  } finally {
    await file.close();
  }
  return fixture;
}

if (process.argv.length !== 3) throw new Error('Uso: node scripts/generate-systemd-journal-fixtures.mjs <directorio nuevo>');
const dir = resolve(process.argv[2]);
await mkdir(dir);
const logs = [];
for (const [name, count, windows] of [
  ['journal-corto.log', 200, false],
  ['journal-intermedio.jsonl', 15_000, true],
  ['journal-carga.ndjson', 1_000_000, true],
]) {
  const fixture = await generate(dir, name, count, windows);
  logs.push(fixture);
  console.log(JSON.stringify(fixture));
}
await writeFile(join(dir, 'manifest.json'), JSON.stringify({ synthetic: true, logs }, null, 2) + '\n', { flag: 'wx' });
