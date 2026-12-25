export const sqlServerSample = [
  '2026-12-24 09:00:00.01 Server      Microsoft SQL Server synthetic startup',
  '2026-12-24 09:00:01.123 spid12s     Synthetic recovery message',
  '2026-12-24 09:00:02.03 Logon       Error: 50001, Severity: 16, State: 1.',
  '2026-12-24 09:00:02.03 Logon       Synthetic diagnostic detail',
  '2026-12-24 09:00:03.03 Backup      Error: 50002, Severity: 10, State: 1.',
  '2026-02-30 09:00:03.03 Server      Invalid calendar',
].join('\n');

export function utf16Fixture(text: string): Uint8Array<ArrayBuffer> {
  const values = new Uint8Array(2 + text.length * 2);
  values.set([255,254]);
  const view = new DataView(values.buffer);
  for (let i = 0; i < text.length; i++) view.setUint16(2+i*2,text.charCodeAt(i),true);
  return values;
}
