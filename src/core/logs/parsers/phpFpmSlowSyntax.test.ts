import sample from './fixtures/php-fpm-native.slowlog?raw';
import { describe, expect, it } from 'vitest';
import { phpFpmSlowDetector } from '../detection/detectors/phpFpmSlow.detector';
import { parsePhpFpmSlowFrame, parsePhpFpmSlowHeader, parsePhpFpmSlowScript } from './phpFpmSlowSyntax';


const lines = sample.split(/\r?\n/).filter(Boolean);

describe('native PHP-FPM slowlog syntax', () => {
  it('identifies complete native blocks and no isolated markers', () => {
    expect(phpFpmSlowDetector.countSampleMatches?.(lines)).toBe(8);
    expect(phpFpmSlowDetector.countSampleMatches?.(lines.slice(0, 2))).toBe(0);
    expect(phpFpmSlowDetector.countSampleMatches?.(lines.slice(0, 3), true)).toBe(0);
    expect(phpFpmSlowDetector.countSampleMatches?.(lines.slice(1))).toBe(4);
  });
  it('preserves local time in normal and debug headers and accepts a BOM', () => {
    expect(parsePhpFpmSlowHeader('\ufeff' + lines[0])).toMatchObject({ pool: 'www', pid: 123, localTime: '18-Dec-2026 10:11:12' });
    expect(parsePhpFpmSlowHeader(lines[4])).toMatchObject({ localTime: '18-Dec-2026 10:21:12.123456', wallTimeMs: Date.UTC(2026, 11, 18, 10, 21, 12, 123) });
    expect(parsePhpFpmSlowHeader('[29-Feb-2025 23:59:59] [pool www] pid 1')).toBeNull();
    expect(parsePhpFpmSlowHeader('[18-Dec-2026 24:00:00] [pool www] pid 1')).toBeNull();
  });
  it('parses both native pointer sizes and special function names', () => {
    expect(parsePhpFpmSlowFrame(lines[2])).toEqual({ functionName: 'execute', file: '/srv/demo/Query.php', line: 42 });
    expect(parsePhpFpmSlowFrame(lines[6])).toEqual({ functionName: '[INCLUDE_OR_EVAL]', file: 'unknown', line: 0 });
    expect(parsePhpFpmSlowFrame('[0x00ab12cd] ???() C:\\test:path.php:20')).toEqual({ functionName: '???', file: 'C:\\test:path.php', line: 20 });
    expect(parsePhpFpmSlowFrame('[0x0001] ???() unknown:0')).toBeNull();
    expect(parsePhpFpmSlowScript(lines[1])).toBe('/srv/demo/public/index.php');
  });
  it('rejects bounded pathological frame text without accepting malformed addresses', () => {
    expect(parsePhpFpmSlowFrame('[0x00ab12cd] ' + 'f() '.repeat(3500) + 'missing source location')).toBeNull();
    expect(parsePhpFpmSlowFrame('[0x00ab12cd] f() :42')).toBeNull();
  });
  it('rejects PHP-FPM error output and decorated Compose logs', () => {
    expect(phpFpmSlowDetector.countSampleMatches?.([
      '[18-Dec-2026 10:11:12] WARNING: [pool www] child 123, script /srv/demo/index.php executing too slow',
      lines[1], lines[2],
    ])).toBe(0);
    expect(phpFpmSlowDetector.countSampleMatches?.(lines.map(line => 'web | ' + line))).toBe(0);
    expect(phpFpmSlowDetector.countSampleMatches?.([lines[0], lines[1], 'foreign log', lines[2]])).toBe(0);
  });
});
