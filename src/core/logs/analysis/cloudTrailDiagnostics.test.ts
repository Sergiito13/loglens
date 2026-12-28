import { describe, expect, it } from 'vitest';
import { processLogFile } from '../processing/processLogFile';
import { createCloudTrailSummary } from './cloudTrailSummary';
import { cloudTrailEditorAdapter } from '../../editor/adapters/cloudTrail.adapter';
import { scanMatches } from '../../editor/relatedIndex';
import { cloudTrailParser } from '../parsers/cloudTrail.parser';
import { cloudTrailRecord } from '../parsers/fixtures/cloudTrailFixture';

const fixtures=[
  {...cloudTrailRecord,eventID:'fixture-duplicate',readOnly:true,managementEvent:true,eventType:'AwsApiCall',eventCategory:'Management',errorCode:'AccessDenied',userIdentity:{type:'AssumedRole',arn:'private-test-arn',principalId:'private-test-principal'}},
  {...cloudTrailRecord,eventID:'fixture-duplicate',readOnly:false,managementEvent:false,eventType:'AwsApiCall',eventCategory:'Data',userIdentity:{type:'IAMUser',arn:'private-test-arn'}},
  {...cloudTrailRecord,eventID:'fixture-unique',readOnly:'true',errorMessage:'AccessDenied',errorCode:'ThrottlingException',awsRegion:'another-region',userIdentity:{type:'AWSService'}},
  {...cloudTrailRecord,eventID:'fixture-clean',eventTime:'2026-12-27T12:00:00Z',errorMessage:'AccessDenied'},
];
const lines=(entry:ReturnType<NonNullable<typeof cloudTrailParser.parseText>>['entries'][number])=>Array.from({length:Number(entry.metadata.endLineNumber)-entry.lineNumber+1},(_,i)=>entry.lineNumber+i);
describe('CloudTrail diagnostics',()=>{
  it('preserves explicit native evidence, duplicate IDs and privacy; no heuristics over errorMessage or string booleans',async()=>{
    const file=new File([JSON.stringify({Records:[...fixtures,false]},null,2)],'cloudtrail.json');
    const result=await processLogFile(file),d=result.cloudTrail!.diagnostics;
    expect(d).toMatchObject({outcomes:{denied:1,'other-error':1,'without-error':2},readOnly:{true:1,false:1,unknown:2},
      management:{true:1,false:1,unknown:2},identity:{both:1,arn:1,principal:1,neither:1},uniqueIds:3,repeatedIds:1,duplicateRecords:2});
    expect(result.cloudTrail!.invalidItems).toBe(1);
    expect(result.cloudTrail!.events).toBe(4);
    expect(JSON.stringify({summary:result.cloudTrail,entries:result.entries,report:result.reportAnalysis})).not.toMatch(/private-test-|fixture-duplicate|fixture-unique|fixture-clean/);
  });
  it('scans exact physical record spans, duplicate IDs, UTC intervals and combines filters',async()=>{
    const raw=JSON.stringify({Records:[fixtures[0],false,...fixtures.slice(1)]},null,2);
    const parsed=cloudTrailParser.parseText!(raw).entries;
    const cases:[Record<string,string>,number[]][]=[
      [{ctOutcome:'denied'},[0]],[{ctOutcome:'error'},[0,2]],[{ctOutcome:'without-error'},[1,3]],
      [{ctDuplicate:'repeated'},[0,1]],[{ctDuplicate:'repeated',ctReadOnly:'false'},[1]],
      [{ctRecord:'3'},[1]],[{ctIdentity:'AWSService'},[2]],[{ctRegion:'another-region'},[2]],
      [{ctCode:'ThrottlingException'},[2]],[{ctEventType:'AwsApiCall'},[0,1]],[{ctCategory:'Data'},[1]],
      [{ctEvidence:'neither'},[2]],[{ctManagement:'unknown'},[2,3]],
      [{ctWindow:Date.parse(fixtures[3].eventTime)+':'+(Date.parse(fixtures[3].eventTime)+60000)},[3]],
    ];
    for(const [filters,indices] of cases){
      const result=await scanMatches(new Blob([raw]),{problem:null,text:'',filters},cloudTrailEditorAdapter);
      expect(result,JSON.stringify(filters)).toEqual(indices.flatMap(i=>lines(parsed[i])));
    }
    const compact=await scanMatches(new Blob([JSON.stringify({Records:fixtures})]),{problem:null,text:'',filters:{ctDuplicate:'repeated'}},cloudTrailEditorAdapter);
    expect(compact).toEqual([1]);
  });
  it('supports empty summary, clean records and malformed envelope without inferring failures',()=>{
    expect(createCloudTrailSummary().finish(0).diagnostics).toMatchObject({uniqueIds:0,duplicateRecords:0,outcomes:{denied:0,'other-error':0,'without-error':0}});
    const summary=createCloudTrailSummary();
    cloudTrailParser.parseText!(JSON.stringify({Records:[cloudTrailRecord]})).entries.forEach(summary.add);
    expect(summary.finish(0).diagnostics.outcomes).toEqual({denied:0,'other-error':0,'without-error':1});
    expect(()=>cloudTrailParser.parseText!('{"Records":[]}')).toThrow();
  });
});
