export const dockerJsonSample = [
  JSON.stringify({log:'Hello café\n',stream:'stdout',time:'2026-12-24T09:00:00.123456789Z'}),
  JSON.stringify({log:'Diagnostic note\nsecond line\n',stream:'stderr',time:'2026-12-24T09:00:01.001Z'}),
  JSON.stringify({log:'unfinished fragment',stream:'stdout',time:'2026-12-24T09:00:02Z'}),
  JSON.stringify({log:'same fragment after rotation\r\n',stream:'stdout',time:'2026-12-24T09:00:03Z'}),
  JSON.stringify({log:'invalid calendar',stream:'stderr',time:'2026-02-30T09:00:03Z'}),
].join('\n');
