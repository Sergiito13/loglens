import {describe,it,expect} from 'vitest';
import {awsVpcFlowParser, VPC_HEADER} from './awsVpcFlow.parser';
import {detectLogFormat} from '../detection/detectLogFormat';
const accept='2 123456789012 eni-0123456789abcdef0 192.0.2.1 198.51.100.2 43210 443 6 12 18446744073709551615 1760000000 1760000060 ACCEPT OK';
const skipped='2 123456789012 eni-0123456789abcdef0 - - - - - - - 1760000000 1760000060 - SKIPDATA';
describe('AWS default v2 flow logs',()=>{
 it('preserves exact counters and UTC, physical lines',()=>{
  const parsed=awsVpcFlowParser.parseText!([VPC_HEADER,accept,'broken',skipped].join('\r\n'));
  expect(parsed.totalNonEmptyLines).toBe(3);
  expect(parsed.entries[0]).toMatchObject({lineNumber:2,timestamp:'2025-10-09T08:53:20.000Z',metadata:{bytes:'18446744073709551615',category:'ACCEPT'}});
  expect(parsed.entries[1]).toMatchObject({lineNumber:4,metadata:{category:'SKIPDATA',bytes:null,action:null}});
  expect(parsed.issues[0].lineNumber).toBe(3);
 });
 it('recognises header and records, not arbitrary fields',()=>{
  expect(detectLogFormat(VPC_HEADER).format).toBe('aws-vpc-flow');
  expect(detectLogFormat(accept).format).toBe('aws-vpc-flow');
  expect(awsVpcFlowParser.parseLine(accept.replace('eni-0123456789abcdef0','not-eni'),1)).toBeNull();
  expect(awsVpcFlowParser.parseLine(accept.replace('192.0.2.1','999.0.0.1'),1)).toBeNull();
  expect(awsVpcFlowParser.parseLine(accept.replace('192.0.2.1','2001:db8::1'),1)).not.toBeNull();
 });
 it('empty input and no fictitious acceptance',()=>{
  expect(awsVpcFlowParser.parseText!('').entries).toEqual([]);
  expect(awsVpcFlowParser.parseLine(skipped.replace('- SKIPDATA','ACCEPT SKIPDATA'),1)).toBeNull();
 });
});
