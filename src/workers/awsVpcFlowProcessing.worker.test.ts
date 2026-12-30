import {describe,it,expect} from 'vitest';
import {processLogFile} from '../core/logs/processing/processLogFile';
import {getEditorAdapter} from '../core/editor/adapters/registry';
import {scanMatches} from '../core/editor/relatedIndex';
import {reportDetails} from '../core/logs/report/reportData';
import {VPC_HEADER} from '../core/logs/parsers/awsVpcFlow.parser';
const record='2 123456789012 eni-0123456789abcdef0 192.0.2.1 198.51.100.2 43210 443 6 12 18446744073709551615 1760000000 1760000060 ACCEPT OK';
const skip='2 123456789012 eni-0123456789abcdef0 - - - - - - - 1760000000 1760000060 - SKIPDATA';
describe('VPC streaming',()=>{
 it('ignores header and preserves physical lines, exact sums and filtering',async()=>{
 const file=new File([VPC_HEADER+'\r\n'+record+'\r\n'+record.replace('ACCEPT','REJECT')+'\r\n'+skip+'\r\nbad'],'vpc.log');
 const lines:number[]=[];
 const result=await processLogFile(file,{chunkSizeBytes:5,maxStoredEntries:1},line=>lines.push(line));
 expect(result).toMatchObject({format:'aws-vpc-flow',totalNonEmptyLines:4,parsedLines:3,invalidLines:1,awsVpcFlow:{records:3,categories:{ACCEPT:1,REJECT:1,SKIPDATA:1,NODATA:0},bytes:'36893488147419103230',packets:'24',byteRecords:2,packetRecords:2}});
 expect(lines).toEqual([2,3,4]);
 expect(reportDetails(result)).toContainEqual({label:'Registros AWS VPC',value:3});
 const adapter=getEditorAdapter('aws-vpc-flow');
 expect(await scanMatches(file,{problem:null,text:'',filters:{vpcCategory:'REJECT'}},adapter,undefined,7)).toEqual([3]);
 expect(await scanMatches(file,{problem:null,text:'',filters:{'vpc-destination':'198.51.100.2'}},adapter,undefined,7)).toEqual([2,3]);
 });
 it('supports empty header and quality-only records',async()=>{
 expect(await processLogFile(new File([VPC_HEADER],'empty.log'))).toMatchObject({parsedLines:0,invalidLines:0,awsVpcFlow:{records:0,byteRecords:0}});
 expect(await processLogFile(new File([skip],'skip.log'))).toMatchObject({awsVpcFlow:{records:1,byteRecords:0,categories:{SKIPDATA:1,ACCEPT:0}}});
 });
});
