/** Invented records only; no data from a real machine. */
export const auditSample = [
  'node=lab-a type=SYSCALL msg=audit(1700000000.123:42): success=no',
  'node=lab-b type=SYSCALL msg=audit(1700000000.123:42): success=yes',
  '',
  'node=lab-a type=PATH msg=audit(1700000000.123:42): name="synthetic.txt"',
  'malformed synthetic record',
  'node=lab-a type=EOE msg=audit(1700000000.123:42):',
  'type=PATH msg=audit(1700000001.124:42): item=0',
  'type=USER_LOGIN msg=audit(1700000002.456:43): msg=\'op=login res=success\'',
].join('\n');
