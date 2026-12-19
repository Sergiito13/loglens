export function traefikRow(extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    StartUTC: '2026-12-19T02:00:00.123456789Z',
    RequestMethod: 'GET', RequestPath: '/demo?demo=1',
    DownstreamStatus: 200, OriginStatus: 200,
    Duration: 12_500_000, OriginDuration: 10_000_000, RetryAttempts: 0,
    RouterName: 'demo@docker', ServiceName: 'api@docker',
    ...extra,
  });
}
