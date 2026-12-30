import { expect, it } from 'vitest';
import { SuricataEveAggregator } from './suricataEveSummary';
import { eveAlert, eveFlow, eveSample } from '../parsers/fixtures/suricataEveFixture';
import { parseSuricataEveLine } from '../parsers/suricataEve.parser';

it('counts explicit alert rule actions separately from verdicts and correlations',()=>{
  const aggregator=new SuricataEveAggregator();
  eveSample.split('\n').forEach((raw,i)=>{const e=parseSuricataEveLine(raw,i+1);if(e)aggregator.add(e);});
  const result=aggregator.result();
  expect(result).toMatchObject({events:4,alerts:2,nonAlerts:2,priorityOne:1,ruleBlocked:1,verdictDrops:1,eventsWithFlow:4});
  expect(result.flows.rows[0]).toMatchObject({name:'123456789',count:3,alerts:2,firstLine:1});
  expect(result.latestAlerts.map(e=>e.line)).toEqual([5,1]);
  expect(result.eventTypes.rows.find(e=>e.name==='flow')).toMatchObject({count:1,alerts:0});
});
it('empty and no-alert summaries use zero, not inferred errors',()=>{
  const aggregator=new SuricataEveAggregator();
  expect(aggregator.result()).toMatchObject({events:0,alerts:0,priorityOne:0,latestAlerts:[]});
  aggregator.add(parseSuricataEveLine(eveFlow,1)!);
  expect(aggregator.result()).toMatchObject({events:1,alerts:0,nonAlerts:1,latestAlerts:[],priorities:{rows:[]}});
});
it('bounds all ranking maps without dropping total counts',()=>{
  const aggregator=new SuricataEveAggregator();
  for(let i=0;i<510;i++) aggregator.add(parseSuricataEveLine(eveAlert.replace('123456789',String(1000+i)), i+1)!);
  const result=aggregator.result();
  expect(result.events).toBe(510);
  expect(result.alerts).toBe(510);
  expect(result.flows.omitted).toBe(10);
  expect(result.flows.rows).toHaveLength(8);
  expect(result.latestAlerts).toHaveLength(10);
});
