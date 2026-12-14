import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const start = Date.UTC(2026, 11, 14, 8);
const probe = 'LOGLENS_ASPNET_CORE_EOF_PROBE';

function makeRecord(index, total) {
  const last = index === total - 1;
  const LogLevel = last ? 'Critical' : index % 89 === 0 ? 'Error' : index % 41 === 0 ? 'Warning'
    : index % 23 === 0 ? 'Debug' : index % 19 === 0 ? 'Trace' : 'Information';
  const date = start + index * 257;
  const zone = index % 11 === 0 ? '+01:00' : 'Z';
  const stamp = new Date(date + (zone === '+01:00' ? 3600_000 : 0)).toISOString().slice(0, -1) + '1234';
  const Category = last ? 'Demo.Workers.Finalizer' : LogLevel === 'Error' ? 'Demo.Services.Catalog'
    : index % 3 === 0 ? 'Microsoft.AspNetCore.Hosting.Diagnostics' : 'Demo.Workers.Queue';
  const Message = last ? probe : LogLevel === 'Error' ? 'No se pudo leer el catálogo de prueba.'
    : LogLevel === 'Warning' ? 'La cola de ejemplo tardó más de lo esperado.'
      : 'Petición de prueba completada.';
  const EventId = last ? -19 : LogLevel === 'Error' ? 102 : LogLevel === 'Warning' ? 9 : index % 4;
  return {
    ...(!last && index % 13 === 0 ? {} : { Timestamp: stamp + (!last && index % 17 === 0 ? '' : zone) }),
    EventId, LogLevel, Category, Message,
    ...(LogLevel === 'Error' || last ? {
      Exception: 'System.InvalidOperationException: Error sintético\n   at Demo.Workers.Queue.Tick()',
    } : {}),
    State: { Message, '{OriginalFormat}': Message },
    ...(index % 9 === 0 ? { Scopes: [{ Message: 'Synthetic trace', TraceId: '0123456789abcdef' }] } : {}),
  };
}

async function generate(dir, filename, events, windows) {
  const file = await open(join(dir, filename), 'wx');
  const newline = windows ? '\r\n' : '\n';
  const fixture = {
    name: filename, events, lines: 0, bytes: 0, invalid: 0, levels: {},
    exceptions: 0, undated: 0, anchor: 0, offset: 0, probe,
  };
  let batch = windows ? '\uFEFF' : '';
  try {
    for (let index = 0; index < events; index++) {
      if (index === 70) {
        batch += newline + '{"EventId":' + newline;
        fixture.lines += 2;
        fixture.invalid++;
      }
      const last = index === events - 1;
      const record = makeRecord(index, events);
      if (last) {
        fixture.anchor = fixture.lines + 1;
        fixture.offset = fixture.bytes + Buffer.byteLength(batch, 'utf8');
      }
      batch += JSON.stringify(record) + (last ? '' : newline);
      fixture.lines++;
      fixture.levels[record.LogLevel] = (fixture.levels[record.LogLevel] ?? 0) + 1;
      if (record.Exception) fixture.exceptions++;
      if (['Warning', 'Error', 'Critical'].includes(record.LogLevel) &&
          !/(?:Z|[+-]\d\d:\d\d)$/u.test(record.Timestamp ?? '')) fixture.undated++;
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

if (process.argv.length !== 3) throw new Error('Uso: node scripts/generate-aspnet-core-fixtures.mjs <directorio nuevo>');
const dir = resolve(process.argv[2]);
await mkdir(dir);
const logs = [];
for (const [name, count, windows] of [
  ['aspnet-core-corto.log', 200, false],
  ['aspnet-core-intermedio.jsonl', 15_000, true],
  ['aspnet-core-carga.ndjson', 1_000_000, true],
]) {
  const fixture = await generate(dir, name, count, windows);
  logs.push(fixture);
  console.log(JSON.stringify(fixture));
}
await writeFile(join(dir, 'manifest.json'), JSON.stringify({ synthetic: true, logs }, null, 2) + '\n', { flag: 'wx' });
