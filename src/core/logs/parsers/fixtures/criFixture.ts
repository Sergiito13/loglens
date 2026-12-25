export const criSample=[
  '2026-12-24T10:00:00.123456789+01:00 stdout P first ',
  '2026-12-24T09:00:00.200Z stderr F diagnostic note',
  '2026-12-24T09:00:00.300Z stdout F second',
  '2026-12-24T09:00:01Z stderr P orphan before gap',
  'bad row',
  '2026-12-24T09:00:02Z stderr F standalone',
  '2026-12-24T09:00:03Z stdout P orphan at EOF',
].join('\n');
