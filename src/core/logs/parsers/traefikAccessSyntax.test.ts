import { describe, expect, it } from 'vitest';
import { readTraefikAccess } from './traefikAccessSyntax';

const request = {
  StartUTC: '2026-12-19T02:00:00.123456789Z',
  RequestMethod: 'GET', RequestPath: '/demo?x=1', DownstreamStatus: 200, Duration: 12_500_000,
};

describe('Traefik access NDJSON recognition', () => {
  it('recognizes native records and StartLocal with offsets', () => {
    expect(readTraefikAccess(' \uFEFF' + JSON.stringify(request))?.timestamp).toBe(request.StartUTC);
    expect(readTraefikAccess(JSON.stringify({
      ...request, StartUTC: undefined, StartLocal: '2026-12-19T03:00:00+01:00',
    }))?.timestamp).toBe('2026-12-19T02:00:00Z');
  });

  it('accepts a locally handled redirect with optional fields dropped', () => {
    expect(readTraefikAccess(JSON.stringify({
      ...request, Duration: undefined, DownstreamStatus: 302, OriginStatus: 0,
    }))).not.toBeNull();
  });

  it.each([
    { StartUTC: '2026-02-31T02:00:00Z' },
    { RequestPath: '/x\nb' },
    { DownstreamStatus: '200' },
    { Duration: -1 },
  ])('rejects invalid required fields or absent format evidence: %j', (fields) => {
    expect(readTraefikAccess(JSON.stringify({ ...request, ...fields }))).toBeNull();
  });

  it.each(['[{}]', '{"level":"error","msg":"server error","time":"2026-12-19T02:00:00Z"}', '{"StartUTC":'])(
    'does not classify generic Traefik service logs or malformed JSON: %s',
    (raw) => expect(readTraefikAccess(raw)).toBeNull(),
  );
});
