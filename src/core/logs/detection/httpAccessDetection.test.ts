import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';

const common = "192.0.2.7 - - [11/Dec/2026:14:30:00 +0100] \"GET /api/health?full=1 HTTP/1.1\" 200 512";
const combined = common + ' "https://example.test/" "Example Browser"';
const nginx = '2026/12/11 08:15:32 [error] 1234#0: *15 connect() failed';

describe('HTTP Access detection', () => {
  it.each([common, combined, common + '\n' + combined])('recognizes Standard HTTP Access: %s', async (text) => {
    expect(detectLogFormat(text)).toMatchObject({ format: 'http-access', name: 'HTTP Access', confidence: 1 });
    expect((await detectFileFormat(new File([text], 'error.log'))).format).toBe('http-access');
  });
  it('does not infer the format from the filename', async () => {
    expect((await detectFileFormat(new File([nginx], 'access.log'))).format).toBe('nginx-error');
    expect((await detectFileFormat(new File([combined], 'error.log'))).format).toBe('http-access');
  });
  it('does not mistake errors or lookalike input for access records', () => {
    expect(detectLogFormat(nginx).format).toBe('nginx-error');
    expect(detectLogFormat('{"status":200}\n' + common + ' incomplete suffix').format).toBe('unknown');
    expect(detectLogFormat(['noise', 'another line', common, 'malformed'].join('\n')).format).toBe('unknown');
  });
  it('rejects samples mixing Access and Error even if one dominates', () => {
    expect(detectLogFormat([nginx, ...Array(9).fill(common)].join('\n')).format).toBe('unknown');
    expect(detectLogFormat([common, ...Array(9).fill(nginx)].join('\n')).format).toBe('unknown');
  });
  it('keeps bounded sampling and supports Windows line endings and BOM', async () => {
    const file = new Blob(['\uFEFF', Array(2000).fill(combined).join('\r\n')]);
    expect(await detectFileFormat(file)).toMatchObject({ format: 'http-access', matchedLines: 50, sampledLines: 50 });
  });
});
