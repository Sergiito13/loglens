import { mkdir, open } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const scenarios = [
  ['INFO', 'o.s.b.w.embedded.tomcat.TomcatWebServer', 'Tomcat started on port 8080 (http)'],
  ['INFO', 'example.orders.OrderService', 'Order accepted'],
  ['INFO', 'example.shipping.DispatchService', 'Shipment queued'],
  ['INFO', 'com.zaxxer.hikari.HikariDataSource', 'Connection pool ready'],
  ['DEBUG', 'example.orders.InventoryClient', 'Respuesta de inventario en caché'],
  ['WARN', 'example.orders.InventoryClient', 'Inventory service slow; retrying in 200 ms'],
  ['WARN', 'com.zaxxer.hikari.pool.HikariPool', 'Thread starvation or clock leap detected'],
];
const failures = [
  ['example.orders.PaymentService', 'org.springframework.web.client.ResourceAccessException',
    'I/O error on inventory request', 'java.net.SocketTimeoutException: Read timed out'],
  ['example.orders.OrderRepository', 'org.springframework.dao.DataAccessResourceFailureException',
    'Could not save order', 'java.sql.SQLTransientConnectionException: Connection is not available'],
  ['example.shipping.DispatchService', 'java.lang.IllegalStateException',
    'Could not dispatch shipment', 'java.io.IOException: Service unavailable'],
];
const epoch = Date.UTC(2026, 11, 12, 8);
const probe = 'LOGLENS_SPRING_EOF_PROBE';

async function generate(dir, name, events, legacy) {
  const nl = legacy ? '\r\n' : '\n';
  const base = 'spring-boot-sintetico-' + name + '.log';
  const output = await open(join(dir, base), 'wx');
  const stats = { name: base, events, lines: 0, bytes: 0, traces: 0, levels: {}, anchor: 0, marker: probe };
  let batch = legacy ? '\uFEFF' : '';
  try {
    for (let i = 0; i < events; i++) {
      const last = i === events - 1;
      const startup = i === 0;
      const incident = i % 6000 >= 4200 && i % 6000 < 4500;
      const failed = last || (incident ? i % 5 === 0 : i % 67 === 7);
      const n = Math.floor(i / 7);
      const [service, exception, detail, cause] = failures[n % failures.length];
      const [level, logger, message] = failed
        ? ['ERROR', service, detail + ' operation=' + (i + 1)]
        : scenarios[startup ? 0 : incident || i % 19 === 2 ? 5 + (n % 2) : n % 5];
      const timestamp = new Date(epoch + i * 713).toISOString();
      const when = legacy ? timestamp.replace('T', ' ').slice(0, -1) : timestamp;
      const thread = startup ? 'main' : i % 11 === 0 ? 'scheduling-1' : 'nio-8080-exec-' + (1 + (i % 16));
      const context = (legacy ? '' : '[orders-demo] ') + '[' + thread.padStart(15) + ']';
      const rows = [when + ' ' + level.padStart(5) + ' 18032 --- ' + context + ' ' + logger.padEnd(42) + ' : ' + message];
      if (failed) {
        rows.push(exception + ': ' + detail,
          '\tat ' + logger + '.execute(Service.java:84)',
          '\tat org.springframework.aop.framework.ReflectiveMethodInvocation.proceed(ReflectiveMethodInvocation.java:184)',
          'Caused by: ' + cause + (last ? ' ' + probe : ''),
          '\tat java.base/java.net.SocketInputStream.read(SocketInputStream.java:115)',
          '\t... 7 common frames omitted');
        stats.traces++;
      }
      if (last) stats.anchor = stats.lines + 1;
      stats.lines += rows.length;
      stats.levels[level] = (stats.levels[level] ?? 0) + 1;
      batch += rows.join(nl) + (last ? '' : nl);
      if (batch.length >= 512 * 1024 || last) {
        await output.writeFile(batch, 'utf8');
        stats.bytes += Buffer.byteLength(batch, 'utf8');
        batch = '';
      }
    }
  } finally {
    await output.close();
  }
  return stats;
}

if (process.argv.length !== 3) throw new Error('Usage: node scripts/generate-spring-boot-fixtures.mjs <new output directory>');
const dir = resolve(process.argv[2]);
// Require a fresh directory, so an existing fixture or real log is never overwritten.
await mkdir(dir);
const logs = [];
for (const [name, events, legacy] of [
  ['corto', 180, false],
  ['intermedio', 12_000, true],
  ['carga', 1_000_000, false],
]) {
  const stats = await generate(dir, name, events, legacy);
  logs.push(stats);
  console.log(JSON.stringify(stats));
}
const manifest = await open(join(dir, 'manifest.json'), 'wx');
try {
  await manifest.writeFile(JSON.stringify({ synthetic: true, logs }, null, 2) + '\n');
} finally {
  await manifest.close();
}
