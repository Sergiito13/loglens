export function caddyRow(extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    logger: 'http.log.access.log0', ts: 1700000000.125, msg: 'handled request',
    request: { method: 'GET', uri: '/health', host: 'app.example' },
    status: 200, duration: 0.125, size: 12, ...extra,
  });
}
