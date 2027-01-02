import { POSTFIX_FORMAT } from '../logs/parsers/postfix.parser';
import { SQUID_FORMAT } from '../logs/parsers/squid.parser';
import { OPENSSH_FORMAT } from '../logs/parsers/openssh.parser';
import { UFW_FORMAT } from '../logs/parsers/ufw.parser';
import { PFSENSE_FILTERLOG_FORMAT } from '../logs/parsers/pfsenseFilterlog.parser';
import { readCloudTrail, MAX_CLOUDTRAIL_BYTES } from '../logs/parsers/cloudTrail.parser';
import { CLOUDTRAIL_FORMAT } from '../logs/parsers/cloudTrailSyntax';
import { LINUX_AUDITD_FORMAT, parseLinuxAuditdLine, outcomeFromBits } from '../logs/parsers/linuxAuditd.parser';
import { MAX_AUDIT_EVENT_GROUPS } from '../logs/analysis/linuxAuditdSummary';
import { readWindowsEventXml } from '../logs/parsers/windowsEventXml.parser';
import { WINDOWS_EVENT_XML_FORMAT, MAX_WINDOWS_XML_BYTES } from '../logs/parsers/windowsEventXmlSyntax';
import { MAX_KUBERNETES_EVENT_BYTES, readKubernetesEventList } from '../logs/parsers/kubernetesEvents.parser';
import { KUBERNETES_EVENTS_FORMAT } from '../logs/parsers/kubernetesEventsSyntax';
import { createPhpErrorRecordReader, PHP_ERROR_FORMAT } from '../logs/parsers/phpError.parser';
import { createTomcatCatalinaRecordReader, TOMCAT_CATALINA_FORMAT } from '../logs/parsers/tomcatCatalina.parser';
import { createJoomlaLineReader } from '../logs/parsers/joomla.parser';
import { JOOMLA_FORMAT } from '../logs/parsers/joomlaSyntax';
import { FORTIGATE_TRAFFIC_FORMAT } from '../logs/parsers/fortigateTraffic.parser';
import { createWindowsFirewallLineReader, WINDOWS_FIREWALL_FORMAT } from '../logs/parsers/windowsFirewall.parser';
import { createZeekConnLineReader, ZEEK_CONN_FORMAT } from '../logs/parsers/zeekConn.parser';
import { createWindowsDhcpAuditReader, WINDOWS_DHCP_AUDIT_FORMAT } from '../logs/parsers/windowsDhcpAudit.parser';
import { createIisW3cLineReader } from '../logs/parsers/iisW3c.parser';
import { IIS_W3C_FORMAT } from '../logs/parsers/iisW3cSyntax';
import { matchesNginxBackend, nginxBackend, type NginxBackendFilter } from '../logs/analysis/nginxBackends';
import { isWithinErrorPeak, type TableTimeRange } from '../logs/processing/tableTimeRange';
import { matchesNginxRoute, type NginxRoute } from '../logs/analysis/nginxRoutes';
import type { EditorAdapter, EditorFilterValues } from './adapters/types';
import { compileEditorFilters } from './filters';
import { laravelExceptionIdentity, laravelExceptionKey } from '../logs/parsers/laravelException';
import { scanLines } from '../logs/processing/scanLines';
import { CriGroupReader } from '../logs/analysis/criSummary';
import { CRI_FORMAT, parseCriLine } from '../logs/parsers/cri.parser';
import { createPhpFpmSlowRecordReader } from '../logs/parsers/phpFpmSlow.parser';
import { PHP_FPM_SLOW_FORMAT } from '../logs/parsers/phpFpmSlowSyntax';
import { createMysqlSlowQueryRecordReader, MYSQL_SLOW_QUERY_FORMAT } from '../logs/parsers/mysqlSlowQuery.parser';
import { createSpringBootRecordReader, SPRING_BOOT_FORMAT } from '../logs/parsers/springBoot.parser';
import type { LaravelExceptionScope } from './types';

export interface MatchQuery {
  problem: string | null;
  route?: NginxRoute;
  backend?: NginxBackendFilter;
  backendEndpoint?: string;
  peakRange?: TableTimeRange;
  laravelException?: LaravelExceptionScope;
  text: string;
  filters: EditorFilterValues;
}

/** Physical line numbers, in file order. No message bodies are retained. */
export async function scanMatches(
  file: Blob,
  query: MatchQuery,
  adapter: EditorAdapter,
  progress?: (bytes: number) => void,
  chunkBytes = 256 * 1024,
): Promise<number[]> {
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > 1024 * 1024) {
    throw new RangeError('Invalid chunk size');
  }
  const matches: number[] = [];
  const needle = query.text.trim().toLowerCase();
  const activeFilters = compileEditorFilters(adapter.filters, query.filters);
  const exceptionKey = query.laravelException && laravelExceptionKey(query.laravelException);
  if (adapter.format === FORTIGATE_TRAFFIC_FORMAT && query.filters.ftRecord === 'invalid') {
    if (activeFilters.length !== 1 || query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    await scanLines(file,(raw,line)=>{if(raw.trim() && (!needle || raw.toLowerCase().includes(needle)) && !adapter.parser.parseLine(raw,line)) matches.push(line);},{chunkSize:chunkBytes,progress});
    return matches;
  }
  if (adapter.format === SQUID_FORMAT && query.filters.squidRecord === 'invalid') {
    if (activeFilters.length !== 1 || query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    await scanLines(file,(raw,line)=>{
      if(raw.trim() && !adapter.parser.parseLine(raw,line) && (!needle||raw.toLowerCase().includes(needle))) matches.push(line);
    },{chunkSize:chunkBytes,progress});
    return matches;
  }
  if ((adapter.format === UFW_FORMAT && query.filters.ufwAction === 'invalid') || (adapter.format === OPENSSH_FORMAT && query.filters.sshEvent === 'invalid-line') || (adapter.format === POSTFIX_FORMAT && query.filters.postfixCategory === 'invalid')) {
    if (activeFilters.length !== 1 || query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    await scanLines(file,(raw,line)=>{
      if(raw.trim() && !adapter.parser.parseLine(raw,line) && (!needle||raw.toLowerCase().includes(needle))) matches.push(line);
    },{chunkSize:chunkBytes,progress});
    return matches;
  }
  if (adapter.format === PFSENSE_FILTERLOG_FORMAT && query.filters.pfAction === 'invalid') {
    // Invalid records have no structured fields; only physical non-empty lines and raw text can match.
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey ||
      Object.keys(query.filters).some(id=>id!=='pfAction')) return matches;
    await scanLines(file,(raw,line)=>{
      if(raw.trim() && !adapter.parser.parseLine(raw,line) && (!needle||raw.toLowerCase().includes(needle))) matches.push(line);
    },{chunkSize:chunkBytes,progress});
    return matches;
  }
  if (adapter.format === WINDOWS_DHCP_AUDIT_FORMAT && query.filters.dhcpRecord === 'invalid') {
    if (activeFilters.length !== 1 || query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    const read = createWindowsDhcpAuditReader();
    await scanLines(file,(raw,line)=>{
      if(read(raw,line).kind==='issue' && (!needle || raw.toLowerCase().includes(needle))) matches.push(line);
    },{chunkSize:chunkBytes,progress});
    return matches;
  }
  if (adapter.format === CLOUDTRAIL_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    if (file.size > MAX_CLOUDTRAIL_BYTES) throw new RangeError('CloudTrail supera 16 MiB.');
    const input = await file.text();
    const counts = new Map<string,number>();
    if (query.filters.ctDuplicate) readCloudTrail(input, entry=>{
      const id=String(entry.metadata.eventID);
      counts.set(id,(counts.get(id)??0)+1);
    },()=>{});
    readCloudTrail(input, entry=>{
      if (query.filters.ctDuplicate && (counts.get(String(entry.metadata.eventID))??0)<2) return;
      if (!activeFilters.every(filter=>filter(entry))) return;
      if (needle && !adapter.searchValues?.(entry).some(value=>String(value??'').toLowerCase().includes(needle))) return;
      const start=Math.max(entry.lineNumber,(matches.at(-1)??0)+1);
      const end=Number(entry.metadata.endLineNumber);
      for(let line=start;line<=end;line++) matches.push(line);
    },()=>{});
    progress?.(file.size);
    return matches;
  }
  if (adapter.format === LINUX_AUDITD_FORMAT && query.filters.auditGrouped) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    const eventBits = new Map<string,number>();
    const selected = query.filters.auditGrouped;
    // The same first-retained event key cap and OR semantics as the dashboard.
    await scanLines(file,(raw,line)=>{
      const entry=parseLinuxAuditdLine(raw,line);
      if(!entry)return;
      const key=String(entry.metadata.eventKey),bits=Number(entry.metadata.resultBits)||0;
      const previous=eventBits.get(key);
      if(previous!==undefined)eventBits.set(key,previous|bits);
      else if(eventBits.size<MAX_AUDIT_EVENT_GROUPS)eventBits.set(key,bits);
    },{chunkSize:chunkBytes,progress:bytes=>progress?.(Math.floor(bytes/2))});
    const physical = compileEditorFilters(adapter.filters,Object.fromEntries(Object.entries(query.filters).filter(([id])=>id!=='auditGrouped')));
    await scanLines(file,(raw,line)=>{
      const entry=parseLinuxAuditdLine(raw,line);
      if(!entry)return;
      const bits=eventBits.get(String(entry.metadata.eventKey));
      if(bits===undefined||(selected!=='grouped'&&outcomeFromBits(bits)!==selected))return;
      if(!physical.every(filter=>filter(entry)))return;
      if(needle&&!adapter.searchValues?.(entry).some(value=>String(value??'').toLowerCase().includes(needle)))return;
      matches.push(line);
    },{chunkSize:chunkBytes,progress:bytes=>progress?.(Math.floor((file.size+bytes)/2))});
    return matches;
  }
  if (adapter.format === CRI_FORMAT && (query.filters.criGroup || query.filters.criWindow)) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    const grouped = compileEditorFilters(adapter.filters, Object.fromEntries(Object.entries(query.filters).filter(([id])=>id==='criGroup'||id==='criWindow')));
    const physical = compileEditorFilters(adapter.filters, Object.fromEntries(Object.entries(query.filters).filter(([id])=>id!=='criGroup'&&id!=='criWindow')));
    const reader = new CriGroupReader((group,matched)=>{
      if(matched&&grouped.every(filter=>filter({format:CRI_FORMAT,lineNumber:group.line,timestamp:group.utc,level:group.stream,message:group.message,raw:'',metadata:{groupComplete:group.complete,fragments:group.fragments}})))matches.push(group.line);
    },entry=>physical.every(filter=>filter(entry))&&(!needle||adapter.searchValues?.(entry).some(value=>String(value??'').toLowerCase().includes(needle))===true));
    await scanLines(file,(raw,line)=>{
      const entry=parseCriLine(raw,line);
      if(entry)reader.add(entry);else reader.breakSequence();
    },{chunkSize:chunkBytes,progress});
    reader.breakSequence();
    return matches.sort((a,b)=>a-b);
  }
  if (adapter.format === WINDOWS_EVENT_XML_FORMAT && activeFilters.length) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    if (file.size > MAX_WINDOWS_XML_BYTES) throw new RangeError('XML supera 32 MiB.');
    const input=await file.text();
    readWindowsEventXml(input,entry=>{
      if (!activeFilters.every(filter=>filter(entry))) return;
      if (needle && ![entry.message,entry.raw,entry.metadata.provider,entry.metadata.eventId,entry.metadata.channel,entry.metadata.computer].some(value=>String(value??'').toLowerCase().includes(needle))) return;
      const end=Number(entry.metadata.endLineNumber);
      const start=Math.max(entry.lineNumber,(matches.at(-1)??0)+1);
      for(let line=start;line<=end;line++) matches.push(line);
    },()=>{ /* Invalid events are not matches. */ });
    progress?.(file.size);
    return matches;
  }
  if (adapter.format === KUBERNETES_EVENTS_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    if (file.size > MAX_KUBERNETES_EVENT_BYTES) throw new Error('El JSON de Kubernetes Events supera 16 MiB.');
    const input = await file.text();
    readKubernetesEventList(input, entry => {
      if (!activeFilters.every(filter => filter(entry))) return;
      if (needle && !adapter.searchValues?.(entry).some(value => String(value ?? '').toLowerCase().includes(needle))) return;
      // Preserve whole matching objects in the physical-line editor. Compact
      // exports may share a line; never emit the same physical line twice.
      const end = Number(entry.metadata.endLineNumber);
      const start = Math.max(entry.lineNumber, (matches.at(-1) ?? 0) + 1);
      for (let line = start; line <= end; line++) matches.push(line);
    }, () => { /* Ignore malformed event objects, not raw source lines. */ });
    progress?.(file.size);
    return matches;
  }
  if (adapter.format === ZEEK_CONN_FORMAT || adapter.format === WINDOWS_FIREWALL_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    const read=adapter.format===WINDOWS_FIREWALL_FORMAT?createWindowsFirewallLineReader():createZeekConnLineReader();
    await scanLines(file,(raw,line)=>{
      const parsed=read(raw,line);
      if(parsed.kind!=='entry'||!activeFilters.every(filter=>filter(parsed.entry)))return;
      if(needle&&!adapter.searchValues?.(parsed.entry).some(value=>String(value??'').toLowerCase().includes(needle)))return;
      matches.push(line);
    },{chunkSize:chunkBytes,progress});
    return matches;
  }
  if (adapter.format === IIS_W3C_FORMAT || adapter.format === JOOMLA_FORMAT || adapter.format === WINDOWS_DHCP_AUDIT_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || exceptionKey) return matches;
    const read = adapter.format === WINDOWS_DHCP_AUDIT_FORMAT ? createWindowsDhcpAuditReader() : adapter.format === JOOMLA_FORMAT ? createJoomlaLineReader() : createIisW3cLineReader();
    await scanLines(file, (raw, line) => {
      const parsed = read(raw, line);
      if (parsed.kind !== 'entry') return;
      const { entry } = parsed;
      if (query.peakRange && !isWithinErrorPeak(entry, query.peakRange)) return;
      if (!activeFilters.every(filter => filter(entry))) return;
      if (needle && !adapter.searchValues?.(entry).some(value => String(value ?? '').toLowerCase().includes(needle))) return;
      matches.push(line);
    }, { chunkSize: chunkBytes, progress });
    return matches;
  }
  if (adapter.format === PHP_ERROR_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || exceptionKey) return matches;
    const traceMatches = new WeakSet();
    const reader = createPhpErrorRecordReader({
      maxTraceChars: 0,
      onIssue() { /* Only parsed diagnostics can match. */ },
      onTraceLine(text, entry) {
        if (needle && text.toLowerCase().includes(needle)) traceMatches.add(entry);
      },
      onRecord({ entry }) {
        if (query.peakRange && !isWithinErrorPeak(entry, query.peakRange)) return;
        if (!activeFilters.every(filter => filter(entry))) return;
        const searchable = [entry.raw, entry.metadata.sourceFile, entry.metadata.sourceLine, entry.metadata.exceptionClass];
        if (needle && !traceMatches.has(entry) && !searchable.some(value => String(value ?? '').toLowerCase().includes(needle))) return;
        matches.push(entry.lineNumber);
      },
    });
    await scanLines(file, (raw, line, byte) => { reader.push(raw, line, byte); }, { chunkSize: chunkBytes, progress });
    reader.finish();
    return matches;
  }

  if (adapter.format === PHP_FPM_SLOW_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) return matches;
    const reader = createPhpFpmSlowRecordReader({
      maxPreviewChars: 0,
      ...(needle ? { matchesRawLine: (raw: string) => raw.toLowerCase().includes(needle) } : {}),
      onRecord({ entry, rawMatched }) {
        if ((!needle || rawMatched) && activeFilters.every((test) => test(entry))) matches.push(entry.lineNumber);
      },
    });
    await scanLines(file, (raw, line, byte) => reader.push(raw, line, byte), { chunkSize: chunkBytes, progress });
    reader.finish();
    return matches;
  }
  if (adapter.format === MYSQL_SLOW_QUERY_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) {
      return matches;
    }
    const reader = createMysqlSlowQueryRecordReader({
      maxPreviewChars: query.filters.queryGroup ? 4096 : 0, maxIssueChars: 0, remainingIssues: () => 0,
      ...(needle ? { matchesSqlLine: (line: string) => line.toLowerCase().includes(needle) } : {}),
      onInvalid() { /* Only parsed events can match. */ },
      onBanner() { /* Startup metadata is not a query. */ },
      onRecord({ entry, sqlMatched }) {
        if (!activeFilters.every((filter) => filter(entry))) return;
        if (needle && !sqlMatched && !adapter.searchValues?.(entry)
          .some((value) => String(value ?? '').toLowerCase().includes(needle))) return;
        matches.push(entry.lineNumber);
      },
    });
    await scanLines(file, (raw, line, byte) => reader.push(raw, line, byte), { chunkSize: chunkBytes, progress });
    reader.finish();
    return matches;
  }
  if (adapter.format === SPRING_BOOT_FORMAT || adapter.format === TOMCAT_CATALINA_FORMAT) {
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey) {
      return matches;
    }
    const traceMatches = new WeakSet();
    const reader = (adapter.format === TOMCAT_CATALINA_FORMAT ? createTomcatCatalinaRecordReader : createSpringBootRecordReader)({
      maxTraceChars: 0,
      onIssue() { /* Only parsed events can match. */ },
      onTraceLine(text, entry) {
        if (needle && text.toLowerCase().includes(needle)) traceMatches.add(entry);
      },
      onRecord({ entry }) {
        if (!activeFilters.every((filter) => filter(entry))) return;
        const searchable = [entry.message, entry.metadata.logger, entry.metadata.thread, entry.metadata.method];
        if (needle && !traceMatches.has(entry) && !searchable.some((value) => String(value ?? '').toLowerCase().includes(needle))) return;
        matches.push(entry.lineNumber);
      },
    });
    await scanLines(file, (raw, line, byte) => { reader.push(raw, line, byte); }, { chunkSize: chunkBytes, progress });
    reader.finish();
    return matches;
  }
  const parsedSearch = adapter.searchParsedMessage || adapter.searchValues;
  const decoder = new TextDecoder('utf-8');
  let pending = '';
  let number = 0;
  const visit = (raw: string) => {
    number++;
    if (needle && !parsedSearch && !raw.toLowerCase().includes(needle)) return;
    if (query.problem !== null || query.route || query.backend || query.backendEndpoint || query.peakRange || exceptionKey || activeFilters.length > 0 || (needle && parsedSearch)) {
      const entry = adapter.parser.parseLine(raw, number);
      if (!entry || !activeFilters.every((matches) => matches(entry))) return;
      if (exceptionKey) {
        const identity = laravelExceptionIdentity(entry);
        if (!identity || laravelExceptionKey(identity) !== exceptionKey) return;
        if (query.laravelException?.level && entry.level !== query.laravelException.level) return;
      }
      if (needle && parsedSearch && !(adapter.searchValues?.(entry) ?? [entry.message])
        .some((value) => String(value ?? '').toLowerCase().includes(needle))) return;
      if (query.peakRange && !isWithinErrorPeak(entry, query.peakRange)) return;
      if (query.backend && !matchesNginxBackend(entry, query.backend)) return;
      if (query.backendEndpoint && nginxBackend(entry) !== query.backendEndpoint) return;
      if (query.route && !matchesNginxRoute(entry, query.route)) return;
      if (query.problem !== null && adapter.classifyProblem(entry) !== query.problem) return;
    }
    matches.push(number);
  };
  if (exceptionKey || adapter.searchValues) {
    await scanLines(file, visit, { chunkSize: chunkBytes, progress });
    return matches;
  }
  const consume = (decoded: string, final = false) => {
    const text = pending + decoded;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== '\r' && text[i] !== '\n') continue;
      if (text[i] === '\r' && i === text.length - 1 && !final) break;
      if (i - start > 1024 * 1024) throw new RangeError('Línea demasiado larga para analizar.');
      visit(text.slice(start, i));
      if (text[i] === '\r' && text[i + 1] === '\n') i++;
      start = i + 1;
    }
    pending = text.slice(start);
    if (pending.length > 1024 * 1024) throw new RangeError('Línea demasiado larga para analizar.');
    if (final && pending.length) visit(pending);
  };
  for (let offset = 0; offset < file.size; offset += chunkBytes) {
    const bytes = await file.slice(offset, offset + chunkBytes).arrayBuffer();
    consume(decoder.decode(bytes, { stream: true }));
    progress?.(offset + bytes.byteLength);
  }
  consume(decoder.decode(), true);
  return matches;
}

export function containsLine(lines: readonly number[], line: number): boolean {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (lines[mid] < line) low = mid + 1;
    else high = mid;
  }
  return lines[low] === line;
}

export type MatchBlock = { kind: 'line'; number: number } | { kind: 'gap'; first: number; last: number };
export const MATCH_PAGE_SIZE = 40;

/** Each physical line belongs to exactly one match page, including its context. */
export function buildMatchPage(matches: readonly number[], offset: number, totalLines: number): MatchBlock[] {
  if (offset >= matches.length) return [];
  const end = Math.min(matches.length, offset + MATCH_PAGE_SIZE);
  let cursor = offset === 0 ? 1 : matches[offset - 1] + 1;
  const blocks: MatchBlock[] = [];
  for (let i = offset; i < end; i++) {
    const number = matches[i];
    if (cursor < number) blocks.push({ kind: 'gap', first: cursor, last: number - 1 });
    blocks.push({ kind: 'line', number });
    cursor = number + 1;
  }
  if (end === matches.length && cursor <= totalLines) blocks.push({ kind: 'gap', first: cursor, last: totalLines });
  return blocks;
}

export function matchDensity(matches: readonly number[], totalLines: number, bins = 80): number[] {
  const counts = Array<number>(bins).fill(0);
  if (totalLines === 0) return counts;
  for (const line of matches) counts[Math.min(bins - 1, Math.floor((line - 1) / totalLines * bins))]++;
  return counts;
}
