import { expect, it } from 'vitest';
import { redactText, prepareExport, MAX_EXPORT_CHARS } from './anonymize';

it('masks addresses, mail, URL credentials and sensitive query values without masking dates', () => {
  const raw = '2026-12-30T12:15:03Z 192.0.2.1:443 [2001:db8::1]:443 ::ffff:192.0.2.5 user@example.test https://alice:secret@example.test/a?access_token=ultrasecret&ok=1&%70assword=hidden';
  const result = redactText(raw);
  for (const secret of ['192.0.2.1', '2001:db8::1', '192.0.2.5', 'user@example.test', 'alice:secret', 'ultrasecret', 'hidden']) expect(result.text).not.toContain(secret);
  expect(result.text).toContain('2026-12-30T12:15:03Z');
  expect(result.text).toContain('&ok=1');
  expect(result.counts.ip).toBe(3);
  expect(result.counts.email).toBe(1);
});

it('masks headers, JWTs, quoted values, nested JSON and escaped sensitive keys', () => {
  const raw = [
    'Authorization: Bearer aaa.bbb.ccc',
    'Cookie: sid=hello; private_cookie=world',
    '{"password":"hello \\"world\\"","nested":{"accessToken":"abcd"},"credentials":{"user":"private","secret":"hide"},"keep":18446744073709551615}',
    '{"\\u0070assword":"encoded-key"}',
    'password="two words" error=failed',
    'jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature',
    'Set-Cookie: sid=last-secret; Secure',
  ].join('\n');
  const result = redactText(raw);
  for (const secret of ['aaa.bbb.ccc','hello','world','abcd','private','hide','encoded-key','two words','eyJhbGci','last-secret']) expect(result.text).not.toContain(secret);
  expect(result.text).toContain('18446744073709551615');
  expect(result.text).toContain('error=failed');
  expect(result.text.split('\n')).toHaveLength(7);
  expect(JSON.parse(result.text.split('\n')[2]).keep).toBeDefined();
});

it('keeps exact original line scope, rejects excessive size and never includes filename', async () => {
  const rows = [{number: 7, text:'192.0.2.1'}, {number: 24,text:'token=secret'}];
  const result = await prepareExport({kind:'rows',rows});
  expect(result.text).toBe('[IP]\n token=[REDACTED]'.replace('\n ', '\n') + '\n');
  expect(result.lines).toBe(2);
  expect(rows[1].text).toBe('token=secret');
  await expect(prepareExport({kind:'rows',rows:[{number:1,text:'x'.repeat(MAX_EXPORT_CHARS+1)}]})).rejects.toThrow();
});
it('protects sensitive report data before Markdown escaping, excludes partial lines and metadata', async () => {
  const data = {
    filename: 'private-customer-alice.log',
    format: 'Test',
    analysis: { physicalLines: 5, first:null,last:null,levels:{error:1},mainError:{message:'email=user@example.test token=secret',level:'error',count:1,first:null,last:null,line:2,lastLine:2,metadata:{secret:'hidden-metadata'}},errorCount:1,rankingLimited:false,peaks:[],peakStepMs:3600000,undatedErrors:1,hasZonelessDates:false },
    details:[{label:'Ruta',value:'/path?token=abcdef&ok=yes'}],
    context:[{line:2,text:'Authorization: Bearer private-token',truncated:false},{line:3,text:'partial-secret',truncated:true}],
  };
  const result = await prepareExport({kind:'report',data});
  for (const secret of ['private-customer-alice.log','user@example.test','token=secret','hidden-metadata','abcdef','private-token','partial-secret']) expect(result.text).not.toContain(secret);
  expect(result.filename).toBe('loglens-informe-redactado.md');
  expect(result.text).toContain('Contexto parcial omitido');
  expect(result.text).toContain('ok=yes');
  expect(data.filename).toBe('private-customer-alice.log');
});

it('preserves ordinary versions, clocks and invalid IPs; masks IPv6 with zone, expanded forms and punctuation', () => {
  const result = redactText('2026-12-30 12:15:03 version=1.2.3.400 malformed=999.0.0.1 IPv6=[fe80::a%eth0]:443 remote=2001:db8:0:1:0:0:0:2. localhost=::1');
  expect(result.text).toContain('12:15:03');
  expect(result.text).toContain('1.2.3.400');
  expect(result.text).toContain('999.0.0.1');
  expect(result.text).not.toContain('fe80::a');
  expect(result.text).not.toContain('2001:db8:0:1:0:0:0:2');
  expect(result.text).not.toContain('::1');
  expect(result.counts.ip).toBe(3);
});

it('whole UTF-8 file keeps physical line endings, rejects binary or malformed UTF-8 and does not add a private filename', async () => {
  const file = new File(['password=hidden\r\n198.51.100.2\r'], 'private.log');
  const result = await prepareExport({kind:'file',file});
  expect(result.text).toBe('password=[REDACTED]\r\n[IP]\r');
  expect(result.lines).toBe(2);
  expect(result.filename).toBe('loglens-registros-redactados.txt');
  expect(await file.text()).toContain('hidden');
  await expect(prepareExport({kind:'file',file:new File([new Uint8Array([0xff,0xfe,0])], 'binary.log')})).rejects.toThrow();
});
