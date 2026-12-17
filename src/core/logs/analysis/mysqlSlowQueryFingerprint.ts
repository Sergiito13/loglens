// Conservative lexical grouping. Unknown SQL modes or executable comments
// must not silently collapse statements with different meanings.
const keywords = new Set(('SELECT WITH RECURSIVE FROM WHERE JOIN INNER LEFT RIGHT CROSS OUTER ON AS AND OR NOT NULL TRUE FALSE IS IN EXISTS BETWEEN LIKE REGEXP CASE WHEN THEN ELSE END GROUP BY HAVING ORDER ASC DESC LIMIT OFFSET UNION ALL DISTINCT INSERT INTO UPDATE SET DELETE VALUES VALUE REPLACE IGNORE RETURNING FOR USING OVER PARTITION WINDOW COLLATE INTERVAL').split(' '));
const word = /[\p{L}\p{N}_$]/u;
const number = /(?:0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/y;
const maxTokens = 512;

export function fingerprintMysqlSlowQuery(sql: string): string | null {
  if (!sql || sql.length > 4096) return null;
  const tokens: string[] = [];
  let ended = false;
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/u.test(ch)) { i++; continue; }
    if (ch === '#' || (sql.startsWith('--', i) && /\s/u.test(sql[i + 2] ?? ''))) {
      const end = sql.indexOf('\n', i + 1);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    if (sql.startsWith('/*', i)) {
      if (sql[i + 2] === '!' || sql[i + 2] === '+') return null;
      const end = sql.indexOf('*/', i + 2);
      if (end < 0) return null;
      i = end + 2;
      continue;
    }
    if (ch === ';') { ended = true; i++; continue; }
    if (ended || tokens.length >= maxTokens || ch === '"') return null;
    if (ch === "'" || ch === '\x60') {
      const start = i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === '\\') return null;
        if (sql[i++] !== ch) continue;
        if (sql[i] === ch) { i++; continue; }
        closed = true;
        break;
      }
      if (!closed) return null;
      tokens.push(ch === "'" ? '?' : sql.slice(start, i));
      continue;
    }
    if (/\d/u.test(ch) || (ch === '.' && /\d/u.test(sql[i + 1] ?? ''))) {
      number.lastIndex = i;
      const match = number.exec(sql);
      if (match && !word.test(sql[number.lastIndex] ?? '')) {
        tokens.push('?');
        i = number.lastIndex;
        continue;
      }
    }
    if (word.test(ch)) {
      const start = i++;
      while (i < sql.length && word.test(sql[i])) i++;
      const token = sql.slice(start, i);
      const upper = token.toUpperCase();
      tokens.push(keywords.has(upper) ? upper : token);
      continue;
    }
    // Keep multi-character operators distinct from adjacent operators.
    const operator = ['<=>', '<=', '>=', '<>', '!=', ':=', '||', '&&', '<<', '>>', '->>', '->']
      .find((op) => sql.startsWith(op, i));
    tokens.push(operator ?? ch);
    i += operator?.length ?? 1;
  }
  const normalized = tokens.join(' ');
  return ended && normalized && normalized.length <= 1024 ? normalized : null;
}
