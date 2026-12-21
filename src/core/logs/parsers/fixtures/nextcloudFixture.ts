/** Synthetic examples: never put real requests, identities or paths here. */
export function nextcloudLine(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    reqId: 'DEMO-request-01', level: 3, time: '2026-12-20T14:35:10+01:00',
    app: 'webdav', message: 'File is locked', version: '32.0.4.1',
    method: 'PUT', url: '/remote.php/dav/files/demo/example.txt',
    exception: { Exception: 'OCP\\Lock\\LockedException', Message: 'File is locked',
      Trace: [{ file: '/sample/lib/Files.php', line: 42, function: 'write' }] },
    ...overrides,
  });
}
