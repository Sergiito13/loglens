import { OPENSSH_FORMAT, OPENSSH_NAME, parseOpenSshLine } from '../logs/parsers/openssh.parser';
import { BIND9_QUERY_FORMAT, parseBind9QueryLine } from '../logs/parsers/bind9Query.parser';
import { FAIL2BAN_FORMAT, FAIL2BAN_NAME, parseFail2banLine } from '../logs/parsers/fail2ban.parser';
import { POSTFIX_FORMAT, POSTFIX_NAME, parsePostfixLine } from '../logs/parsers/postfix.parser';
import { SQUID_FORMAT, parseSquidLine, squidSafeFields } from '../logs/parsers/squid.parser';
import { UFW_FORMAT, parseUfwLine } from '../logs/parsers/ufw.parser';
import { MODSECURITY_FORMAT, parseModsecurityLine } from '../logs/parsers/modsecurity.parser';
import { generateMarkdownReport } from '../logs/report/generateMarkdownReport';
import type { ReportData } from '../logs/report/reportData';
import { normalizeReportOptions, type ReportOptions } from '../logs/report/reportOptions';

export const MAX_EXPORT_CHARS = 4 * 1024 * 1024;
export const RULE_LABELS = {
  ip: 'Direcciones IP', email: 'Correos', query: 'Parámetros sensibles',
  auth: 'Autorización y cookies', jwt: 'JWT', fields: 'Campos sensibles', omitted: 'Datos omitidos',
} as const;
type Rule = keyof typeof RULE_LABELS;
export type Counts = Record<Rule, number>;
export const isOpenSshReportFormat = (format: string | undefined) => format === OPENSSH_NAME || format === OPENSSH_FORMAT;
export const isFail2banReportFormat = (format: string | undefined) => format === FAIL2BAN_NAME || format === FAIL2BAN_FORMAT;
export const isPostfixReportFormat = (format: string | undefined) => format === POSTFIX_NAME || format === POSTFIX_FORMAT;
export type ExportSource =
  | { kind: 'rows'; format?: string; rows: { number: number; text: string }[] }
  | { kind: 'file'; file: File; format?: string }
  | { kind: 'report'; data: ReportData; options?: ReportOptions };
export type ExportResult = { text: string; counts: Counts; lines: number; filename: string };
const emptyCounts = (): Counts => ({ ip: 0, email: 0, query: 0, auth: 0, jwt: 0, fields: 0, omitted: 0 });
const sensitive = (key: string) => /^(?:password|passwd|passphrase|pwd|pass|secret|clientsecret|apikey|accesskey|accesskeyid|secretaccesskey|privatekey|token|accesstoken|refreshtoken|idtoken|sessiontoken|sessionid|authorization|proxyauthorization|cookie|setcookie|credentials?|credential|username|user|email|signature|sig|code|xapikey|auth|authtoken|securitytoken)$/iu.test(key.replace(/[-_.]/gu, ''));
const placeholder = '[REDACTED]';

function quotedEnd(text: string, start: number): number {
  const quote = text[start];
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === quote) return i + 1;
    else if (text[i] === '\n' || text[i] === '\r') return i;
  }
  return text.length;
}

/** Preserve unmodified JSON tokens (including uint64 numbers); never parse/re-serialize the document. */
function redactJsonFields(input: string, counts: Counts): string {
  const keys = /"(?:[^"\\\r\n]|\\.)*"\s*:\s*/gu;
  let result = '', offset = 0;
  for (let match = keys.exec(input); match; match = keys.exec(input)) {
    const keyEnd = match[0].lastIndexOf('"') + 1;
    let key: string;
    try { key = JSON.parse(match[0].slice(0, keyEnd)); } catch { continue; }
    if (!sensitive(key)) continue;
    const start = keys.lastIndex;
    let end = start;
    if (input[start] === '"') end = quotedEnd(input, start);
    else if (input[start] === '{' || input[start] === '[') {
      // Consume nested objects/arrays, including multiline containers. Fail closed on malformed containers.
      const stack = [input[start] === '{' ? '}' : ']'];
      for (end = start + 1; end < input.length && stack.length; end++) {
        const c = input[end];
        if (c === '"') end = quotedEnd(input, end) - 1;
        else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
        else if (c === '}' || c === ']') {
          if (stack.pop() !== c) { end = input.length; break; }
        }
      }
    } else {
      while (end < input.length && !/[,}\]\s]/u.test(input[end])) end++;
    }
    if (end === start) continue;
    counts.fields++;
    // Preserve physical newline count while removing nested values; indentation may change.
    const breaks = input.slice(start, end).match(/\r\n|\r|\n/gu)?.join('') ?? '';
    result += input.slice(offset, start) + '"' + placeholder + '"' + breaks;
    offset = end;
    keys.lastIndex = end;
  }
  return result + input.slice(offset);
}

export function redactText(input: string, counts: Counts = emptyCounts()): { text: string; counts: Counts } {
  if (input.length > MAX_EXPORT_CHARS) throw new RangeError('Exportación superior al límite de 4 MiB de texto.');
  let text = redactJsonFields(input, counts);
  text = text.replace(/([?&;])([^?&;=\s"'<>#]+)=([^&;\s"'<>#]*)/gu, (all, separator: string, key: string) => {
    let decoded = key;
    try { decoded = decodeURIComponent(key); } catch { /* malformed encoding: exact literal key only */ }
    if (!sensitive(decoded)) return all;
    counts.query++;
    return separator + key + '=' + placeholder;
  });
  // Unstructured headers are deliberately conservative: redact the entire remaining physical line.
  text = text.replace(/\b((?:proxy-)?authorization|set-cookie|cookie)(\s*:\s*)([^\r\n]+)/giu, (_all, key: string, separator: string) => {
    counts.auth++;
    return key + separator + placeholder;
  });
  text = text.replace(/\b(Bearer|Basic)\s+[^\s"',;<>]+/giu, (_all, scheme: string) => {
    counts.auth++;
    return scheme + ' ' + placeholder;
  });
  text = text.replace(/\b(?:https?|ftp):\/\/[^\s/@]+@/giu, (all) => {
    counts.auth++;
    return all.slice(0, all.indexOf('://') + 3) + placeholder + '@';
  });
  text = text.replace(/\b(eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)(?![A-Za-z0-9_-])/gu, () => {
    counts.jwt++;
    return placeholder;
  });
  text = text.replace(/(^|[\s,;])([\w.-]+)(\s*[=:]\s*)("(?:[^"\\\r\n]|\\.)*"|'(?:[^'\\\r\n]|\\.)*'|[^\s,;&"'<>]+)/gu, (all, prefix: string, key: string, separator: string, value: string) => {
    if (!sensitive(key) || value === placeholder || value === '"' + placeholder + '"') return all;
    counts.fields++;
    return prefix + key + separator + placeholder;
  });
  text = text.replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, () => {
    counts.email++;
    return '[EMAIL]';
  });
  // URL parser validates the candidate as IPv6 without accepting clock times or malformed strings.
  text = text.replace(/(?<![\w:])(?:[0-9a-f]{0,4}:){2,}[0-9a-f:.]+(?:%[\w.-]+)?|(?<![\w:])::(?![\w:])/giu, (candidate) => {
    const address = candidate.replace(/\.+$/u, '');
    try { new URL('http://[' + address.split('%')[0] + ']/'); } catch { return candidate; }
    counts.ip++;
    return '[IP]' + candidate.slice(address.length);
  });
  text = text.replace(/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)/gu, (candidate) => {
    if (candidate.split('.').some(part => Number(part) > 255)) return candidate;
    counts.ip++;
    return '[IP]';
  });
  if (text.length > MAX_EXPORT_CHARS) throw new RangeError('La salida supera el límite de 4 MiB de texto.');
  return { text, counts };
}

export async function prepareExport(source: ExportSource): Promise<ExportResult> {
  const counts = emptyCounts();
  let text: string;
  let lines: number;
  if (source.kind === 'report') {
    // Sanitize before Markdown escapes; never use the original filename or truncated raw context.
    const { data } = source;
    const options = normalizeReportOptions(source.options);
    const includes = (section: ReportOptions['sections'][number]) => options.sections.includes(section);
    const scrub = (value: string) => redactText(data.filename ? value.replaceAll(data.filename, () => { counts.omitted++; return '[Archivo omitido]'; }) : value, counts).text;
    const error = data.analysis.mainError;
    const omitFreeText = isFail2banReportFormat(data.format) || isOpenSshReportFormat(data.format) || isPostfixReportFormat(data.format);
    const levels: Record<string, number> = Object.create(null);
    if (includes('levels')) for (const [key, value] of Object.entries(data.analysis.levels)) { const safe = scrub(key); levels[safe] = (levels[safe] ?? 0) + value; }
    const analysis = { ...data.analysis, levels,
      mainError: error && { ...error,
        message: includes('mainError') && options.preset !== 'executive' ? omitFreeText ? (counts.omitted++, '[Mensaje omitido]') : scrub(error.message) : '',
        level: includes('mainError') ? scrub(error.level) : '',
        first: includes('mainError') && error.first ? scrub(error.first) : null,
        last: includes('mainError') && error.last ? scrub(error.last) : null, metadata: {} },
      first: data.analysis.first && scrub(data.analysis.first), last: data.analysis.last && scrub(data.analysis.last) };
    counts.omitted++; // source filename
    text = generateMarkdownReport({ ...data, filename: 'Archivo omitido', format: scrub(data.format), analysis,
      // Unselected content must not contribute redaction counts or be passed to the renderer.
      details: includes('details') ? data.details.map((detail,index) => options.preset === 'executive' && index >= 4 ? { label: '', value: '' } : { label: scrub(detail.label), value: typeof detail.value === 'string' ? scrub(detail.value) : detail.value }) : [],
      context: includes('context') ? data.context.map(row => {
        if (row.truncated) { counts.omitted++; return { ...row, text: '[Contexto parcial omitido]' }; }
        if(omitFreeText){counts.omitted++;return {...row,text:'[Contexto omitido]'};}
        return { ...row, text: scrub(row.text) };
      }) : [],
    }, options);
    text = '> Exportación redactada: las reglas no garantizan anonimato. Revisa antes de compartir.\n\n' + text;
    lines = text.split('\n').length;
  } else {
    let raw: string;
    if (source.kind === 'file') {
      if (source.file.size > MAX_EXPORT_CHARS) throw new RangeError('Archivo superior a 4 MiB. Exporta únicamente el tramo cargado.');
      raw = new TextDecoder('utf-8', { fatal: true }).decode(await source.file.arrayBuffer());
      if (raw.includes('\0')) throw new TypeError('Este archivo no es texto UTF-8. Exporta un tramo del editor.');
      lines = raw ? raw.split(/\r\n|\r|\n/u).length - Number(/(?:\r\n|\r|\n)$/u.test(raw)) : 0;
    } else {
      if (source.rows.reduce((sum, row) => sum + row.text.length + 1, 0) > MAX_EXPORT_CHARS) throw new RangeError('Tramo superior a 4 MiB.');
      raw = source.rows.map(row => row.text).join('\n') + (source.rows.length ? '\n' : '');
      lines = source.rows.length;
    }
    if (source.format === BIND9_QUERY_FORMAT) {
      // DNS names, endpoints, views and ECS can identify users or disclose internal infrastructure.
      text = raw.split(/(\r\n|\r|\n)/u).map((line, index) => {
        if (index % 2 || !line.trim()) return line;
        counts.omitted++;
        const entry = parseBind9QueryLine(line, 1);
        return entry ? JSON.stringify({timestamp:entry.timestamp,recursion_desired:entry.metadata.recursionDesired,tcp:entry.metadata.tcp,has_ecs:entry.metadata.ecs!==null}) : '[Registro no interpretado omitido]';
      }).join('');
    } else if (source.format === FAIL2BAN_FORMAT) {
      // The unstructured text, jail, identifiers, PID and module can contain secrets.
      text = raw.split(/(\r\n|\r|\n)/u).map((line, index) => {
        if (index % 2 || !line.trim()) return line;
        counts.omitted++;
        const entry = parseFail2banLine(line, 1);
        return entry ? JSON.stringify({timestamp:entry.timestamp,level:entry.level,category:entry.metadata.category}) : '[Registro no interpretado omitido]';
      }).join('');
    } else if (source.format === MODSECURITY_FORMAT) {
      // Capture fields and even malformed rows can contain arbitrary secrets.
      // Keep only fixed labels and numeric observations, never arbitrary strings.
      text = raw.split(/(\r\n|\r|\n)/u).map((line, index) => {
        if (index % 2 || !line.trim()) return line;
        counts.omitted++;
        const entry = parseModsecurityLine(line, 1);
        return entry ? JSON.stringify({transaction:{time_stamp:entry.timestamp, is_interrupted:entry.metadata.interrupted??null, message_count:entry.metadata.messageCount??null, http_code:entry.metadata.status??null}}) : '[Registro no interpretado omitido]';
      }).join('');
    } else if (source.format === POSTFIX_FORMAT) {
      // Mail logs may contain recipient data, identifiers and opaque relay replies.
      text = raw.split(/(\r\n|\r|\n)/u).map((line, index) => {
        if (index % 2 || !line.trim()) return line;
        counts.omitted++;
        const entry = parsePostfixLine(line, 1);
        return entry ? JSON.stringify({timestamp:entry.timestamp,level:entry.level,category:entry.metadata.category,
          deliveryStatus:entry.metadata.deliveryStatus,queueStatus:entry.metadata.queueStatus,dsn:entry.metadata.dsn,delay:entry.metadata.delay,noQueue:entry.metadata.noQueue}) : '[Registro no interpretado omitido]';
      }).join('');
    } else if (source.format === SQUID_FORMAT) {
      // URI, ident, client, peer and media type can contain arbitrary secrets.
      text = raw.split(/(\r\n|\r|\n)/u).map((line, index) => {
        if (index % 2 || !line.trim()) return line;
        counts.omitted++;
        const entry = parseSquidLine(line, 1);
        return entry ? JSON.stringify({timestamp:entry.timestamp,...squidSafeFields(entry)}) : '[Registro no interpretado omitido]';
      }).join('');
    } else if (source.format === OPENSSH_FORMAT) {
      // Authentication records contain arbitrary user/host identifiers and key data.
      text = raw.split(/(\r\n|\r|\n)/u).map((line,index)=>{
        if(index%2||!line.trim())return line;
        counts.omitted++;
        const entry=parseOpenSshLine(line,1);
        if(!entry)return '[Registro no interpretado omitido]';
        const m=entry.metadata;
        return JSON.stringify({timestamp:entry.timestamp,event:m.event,method:m.methodFamily,ipVersion:m.ipVersion,sourcePort:m.sourcePort,preauth:m.preauth,invalidUser:m.invalidUser});
      }).join('');
    } else if (source.format === UFW_FORMAT) {
      // UFW kernel fields can include identifying MAC, interfaces, hosts,
      // and arbitrary additional values. Only project a closed set of
      // protocol labels plus validated numeric observations and UTC.
      const supportedProtocols = new Set(['TCP','UDP','ICMP','ICMPV6','IPV6-ICMP','IGMP','SCTP','DCCP','GRE','ESP','AH']);
      text = raw.split(/(\r\n|\r|\n)/u).map((line, index) => {
        if (index % 2 || !line.trim()) return line;
        counts.omitted++;
        const entry = parseUfwLine(line, 1);
        if (!entry) return '[Registro no interpretado omitido]';
        const m = entry.metadata;
        const protocol = String(m.protocol).toUpperCase();
        return JSON.stringify({timestamp:entry.timestamp,action:m.nativeAction,ipVersion:m.ipVersion,
          protocol:supportedProtocols.has(protocol)?protocol:null,length:m.length,
          sourcePort:m.sourcePort,destinationPort:m.destinationPort,icmpType:m.icmpType,icmpCode:m.icmpCode});
      }).join('');
    } else text = redactText(raw, counts).text;
  }
  if (text.length > MAX_EXPORT_CHARS) throw new RangeError('La salida supera 4 MiB.');
  return { text, counts, lines, filename: source.kind === 'report' ? 'loglens-informe-redactado.md' : 'loglens-registros-redactados.txt' };
}
