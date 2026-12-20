import type { LaravelExceptionIdentity } from '../parsers/laravelException';

type Location = NonNullable<LaravelExceptionIdentity['location']>;
const projectPath = /(?:^|\/)(?:app|routes|database|resources)\/(?:[^/]+\/)*[^/]+\.php$/iu;

export function isLaravelVendorPath(path: string) {
  return /(?:^|\/)vendor\//iu.test(path.replace(/\\+/gu, '/'));
}

export function laravelProjectPath(path: string): string | null {
  const slash = path.replace(/\\+/gu, '/');
  if (isLaravelVendorPath(slash)) return null;
  const match = projectPath.exec(slash);
  return match ? match[0].replace(/^\//u, '') : null;
}

/** Reads only stack frame locations, never arguments or raw context. */
export function firstLaravelProjectFrame(trace: unknown): Location | undefined {
  if (typeof trace !== 'string') return;
  for (const match of trace.matchAll(/^#\d+\s+((?:\/|[a-z]:[/\\]|\\\\)[^\r\n]{1,2048}?)\((\d+)\):/gimu)) {
    const [, path, rawLine] = match;
    const line = Number(rawLine);
    if (line > 0 && Number.isSafeInteger(line) && laravelProjectPath(path)) return { path, line };
  }
}
