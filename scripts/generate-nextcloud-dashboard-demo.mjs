import { writeFileSync } from 'node:fs';
const apps = ['webdav', 'files', 'files_external', 'core', 'backgroundjob', 'dav'];
const requests = Array.from({ length: 60 }, (_, i) => 'DEMO-' + (i + 1).toString().padStart(3, '0'));
const exceptions = ['OCP\\Lock\\LockedException', 'Sabre\\DAV\\Exception\\ServiceUnavailable', 'RuntimeException'];
const lines = Array.from({ length: 240 }, (_, i) => {
  const level = i % 23 === 0 ? 4 : i % 7 === 0 ? 3 : i % 9 === 0 ? 2 : i % 3 === 0 ? 0 : 1;
  const app = i % 43 === 0 ? 'no app in context' : level >= 3 && i % 2 === 0 ? 'webdav' : apps[i % apps.length];
  const reqId = i % 47 === 0 ? '--' : level >= 2 ? requests[i % 5] : requests[i % requests.length];
  return JSON.stringify({
    reqId, level, time: i === 22 ? 'Local clock' : new Date(Date.UTC(2026, 11, 27, 8, i * 2)).toISOString(),
    app, message: level >= 3 ? 'Synthetic service diagnostic' : level === 2 ? 'Synthetic retry notice' : 'Synthetic activity',
    version: '32.0.4.1', method: 'PROPFIND', url: '/remote.php/dav/files/demo/example.txt',
    ...(level >= 2 ? { exception: { Exception: exceptions[i % exceptions.length] } } : {}),
  });
});
lines.splice(31, 0, 'malformed synthetic record');
writeFileSync(new URL('../docs/examples/nextcloud-dashboard-demo.log', import.meta.url), lines.join('\n') + '\n');
