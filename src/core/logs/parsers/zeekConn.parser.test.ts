import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { zeekConnParser, createZeekConnLineReader, ZEEK_CONN_FORMAT } from './zeekConn.parser';

export const connRow = {
  ts: 1760000000.125, uid: 'Ctest001', 'id.orig_h': '192.0.2.7', 'id.orig_p': 50123,
  'id.resp_h': '2001:db8::8', 'id.resp_p': 443, proto: 'tcp', service: 'ssl',
  duration: .125, orig_bytes: 256, resp_bytes: 0, conn_state: 'SF', orig_pkts: 4, resp_pkts: 3, missed_bytes: 0, history: 'ShADadFf',
};
export const fields = ['ts','uid','id.orig_h','id.orig_p','id.resp_h','id.resp_p','proto','service','duration','orig_bytes','resp_bytes','conn_state','orig_pkts','resp_pkts','missed_bytes','history'];
export const types = ['time','string','addr','port','addr','port','enum','string','interval','count','count','string','count','count','count','string'];
export const header = (cols = fields, ty = types, separator = '\t', path = 'conn') => [
  '#separator \\x' + separator.charCodeAt(0).toString(16).padStart(2,'0'), '#set_separator' + separator + ',', '#empty_field' + separator + '(empty)', '#unset_field' + separator + '-',
  '#path' + separator + path, '#open' + separator + '2026-10-12-10-00-00',
  ['#fields',...cols].join(separator), ['#types',...ty].join(separator),
].join('\n');
export const row = (value: Record<string,unknown> = connRow, cols = fields, separator = '\t') =>
  cols.map(key => value[key] == null ? '-' : String(value[key])).join(separator);

describe('Zeek conn.log', () => {
  it('distinguishes JSON records from other Zeek streams and generic JSON', () => {
    expect(detectLogFormat(JSON.stringify(connRow)).format).toBe(ZEEK_CONN_FORMAT);
    const dns = Object.fromEntries(Object.entries(connRow).filter(([k]) => !['conn_state','history','orig_pkts','resp_pkts','missed_bytes'].includes(k)));
    expect(detectLogFormat(JSON.stringify({...dns, query:'test.example'})).format).not.toBe(ZEEK_CONN_FORMAT);
    expect(detectLogFormat(JSON.stringify({ts:1,uid:'foo',message:'generic'})).format).not.toBe(ZEEK_CONN_FORMAT);
    expect(detectLogFormat('').format).toBe('unknown');
  });
  it('parses JSON timestamp UTC, numeric zero and IPv6', () => {
    const entry = zeekConnParser.parseLine(JSON.stringify(connRow),7);
    expect(entry).toMatchObject({lineNumber:7, timestamp:new Date(connRow.ts*1000).toISOString(),level:'SF',metadata:{originHost:'192.0.2.7',respHost:'2001:db8::8',duration:.125,origBytes:256,respBytes:0, state:'SF',category:'complete'}});
    expect(zeekConnParser.parseLine(JSON.stringify({...connRow,'id.orig_h':'999.0.0.1'}),1)).toBeNull();
    expect(zeekConnParser.parseLine(JSON.stringify({...connRow,'id.resp_p':65536}),1)).toBeNull();
  });
  it('retains explicit incomplete states and missing values rather than inventing zero', () => {
    const entry = zeekConnParser.parseLine(JSON.stringify({...connRow,conn_state:'S0',duration:null,orig_bytes:null,resp_bytes:-1,orig_pkts:'3'}),2);
    expect(entry?.metadata).toMatchObject({state:'S0',category:'noReply',duration:null,origBytes:null,respBytes:null,origPackets:null});
    expect(zeekConnParser.parseLine('{',1)).toBeNull();
    expect(zeekConnParser.parseLine(JSON.stringify({...connRow,conn_state:'error'}),1)?.level).toBe('Sin estado clasificable');
  });
  it('reads TSV headers including custom separators, reordered fields, missing and malformed rows', () => {
    const cols = [...fields].reverse(), ty = [...types].reverse();
    const text = header(cols,ty,'|')+'\r\n'+row({...connRow,service:undefined,duration:undefined},cols,'|')+'\r\nmalformed\n#close|end';
    expect(detectLogFormat(text).format).toBe(ZEEK_CONN_FORMAT);
    const parsed = zeekConnParser.parseText!(text);
    expect(parsed.entries[0]).toMatchObject({lineNumber:9,metadata:{state:'SF',service:null,duration:null,respBytes:0}});
    expect(parsed.issues[0]?.lineNumber).toBe(10);
    expect(parsed.totalNonEmptyLines).toBe(2);
  });
  it('rejects foreign path, bare rows, invalid header types and stale schemas', () => {
    expect(detectLogFormat(header(fields,types,'\t','dns')+'\n'+row()).format).not.toBe(ZEEK_CONN_FORMAT);
    const read = createZeekConnLineReader();
    header().split('\n').forEach((line,i)=>read(line,i+1));
    expect(read(row(),9).kind).toBe('entry');
    read('#path\thttp',10);
    expect(read(row(),11).kind).toBe('issue');
    expect(createZeekConnLineReader()(row(),1).kind).toBe('issue');
    expect(zeekConnParser.parseText!(header(fields, ['time'])+'\n'+row()).entries).toHaveLength(0);
    expect(detectLogFormat(header(fields,['time'])+'\n'+row()).format).not.toBe(ZEEK_CONN_FORMAT);
    expect(detectLogFormat(header()+'\n'+row()+'\n'+header(fields,types,'\t','http')+'\n'+row()).format).not.toBe(ZEEK_CONN_FORMAT);
  });
  it('identifies header-only conn files and reports zero entries', () => {
    expect(detectLogFormat(header()).format).toBe(ZEEK_CONN_FORMAT);
    expect(zeekConnParser.parseText!(header()).entries).toHaveLength(0);
  });
});
