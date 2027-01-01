import { createJoomlaFieldsState } from '../logs/parsers/joomlaSyntax';
import { createWindowsDhcpFieldsState } from '../logs/parsers/windowsDhcpAudit.parser';
import { createIisFieldsState } from '../logs/parsers/iisW3c.parser';
import { scanLines } from '../logs/processing/scanLines';

type Fields = ReadonlyMap<string, number> | null;
const MAX_LAYOUT_CHANGES = 1024;

/** Index only schema changes; stop inspecting rather than guessing past the bound. */
async function buildFieldsIndex(file: Blob, update: ReturnType<typeof createIisFieldsState> | ReturnType<typeof createJoomlaFieldsState> | ReturnType<typeof createWindowsDhcpFieldsState>, chunkSize?: number, dhcp=false) {
  const changes: Array<{ line: number; fields: Fields }> = [];
  let previous = '';
  let cutoff = Infinity;

  await scanLines(file, (raw, line) => {
    if (dhcp ? !/^\s*(?:Microsoft DHCP Service Activity Log|ID\s*,\s*Date\s*,)/iu.test(raw) : !/^\s*#(?:Fields|Software):/iu.test(raw)) return;
    const { fields } = update(raw);
    const key = fields ? [...fields.keys()].join(' ') : '';
    if (key === previous) return;
    if (changes.length === MAX_LAYOUT_CHANGES) { cutoff = line; return false; }
    previous = key;
    changes.push({ line, fields });
  }, { chunkSize });

  return (line: number): Fields => {
    if (line >= cutoff) return null;
    let low = 0, high = changes.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (changes[mid].line < line) low = mid + 1;
      else high = mid;
    }
    return changes[low - 1]?.fields ?? null;
  };
}

export const buildIisFieldsIndex = (file: Blob, chunkSize?: number) => buildFieldsIndex(file, createIisFieldsState(), chunkSize);
export const buildWindowsDhcpFieldsIndex = (file: Blob, chunkSize?: number) => buildFieldsIndex(file, createWindowsDhcpFieldsState(), chunkSize, true);
export const buildJoomlaFieldsIndex = (file: Blob, chunkSize?: number) => buildFieldsIndex(file, createJoomlaFieldsState(), chunkSize);
