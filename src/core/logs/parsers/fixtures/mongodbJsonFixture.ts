export function mongoRecord(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ t: { $date: '2026-12-26T10:00:00.123Z' }, s: 'I', c: 'NETWORK', id: 1001,
    ctx: 'conn1', msg: 'Synthetic connection', ...overrides });
}

export const mongodbSample = [
  mongoRecord({msg: 'Synthetic error word, informational only'}),
  mongoRecord({t: {$date: '2026-12-26T11:00:01.210+01:00'}, s:'E', c:'STORAGE', id:1002, ctx:'checkpoint', msg:'Synthetic storage error'}),
  '',
  mongoRecord({s:'W', msg:'Synthetic warning', ctx:'conn2'}),
  mongoRecord({c:'COMMAND', id:51803, msg:'Slow query', attr:{ns:'demo.items', command:{find:'items',filter:{synthetic:true}},durationMillis:120,planSummary:'COLLSCAN',docsExamined:42}}),
  mongoRecord({c:'COMMAND', id:51803, msg:'Slow query', attr:{ns:'demo.items'}}),
  mongoRecord({t: {$date:'2026-12-26T10:00:02.201Z'}, s:'F', c:'CONTROL', id:1003, ctx:'startup',msg:'Synthetic fatal'}),
  mongoRecord({s:'D3',c:'QUERY',ctx:'conn3',msg:'Synthetic planner metric',attr:{durationMillis:9999}}),
  mongoRecord({s:'unknown'}),
  mongoRecord({c:'COMMAND', id:51803,msg:'Slow query',attr:{ns:'demo.orders', durationMillis:250}, truncated:{attr:{command:{}}}}),
].join('\n');
