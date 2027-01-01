import { describe, expect, it } from 'vitest';
import { parseFail2banLine } from './fail2ban.parser';
const prefix='2026-12-31 16:00:00,123 fail2ban.';
describe('Fail2ban native lines',()=>{
 it('preserves local wall time, source line and literal severity',()=>{
  const entry=parseFail2banLine(prefix+'filter [123]: INFO [sshd] Found 192.0.2.1 - 2026-12-31 16:00:00',7);
  expect(entry).toMatchObject({format:'fail2ban',lineNumber:7,timestamp:'2026-12-31T16:00:00.123',level:'INFO',metadata:{category:'found',jail:'sshd',subject:'192.0.2.1',module:'filter',pid:'123'}});
 });
 it('separates native notices without inventing success or attacks',()=>{
  for(const [event,category] of [['Ban','ban'],['Unban','unban'],['Restore Ban','restore'],['Reban','reban'],['Repeal Ban','repeal']] as const)
   expect(parseFail2banLine(prefix+'actions [123]: NOTICE [sshd] '+event+' 2001:db8::1',2)?.metadata).toMatchObject({category,jail:'sshd',subject:'2001:db8::1'});
  expect(parseFail2banLine(prefix+'actions [123]: ERROR Failed to execute ban jail',3)?.metadata.category).toBe('other');
  expect(parseFail2banLine(prefix+'server [123]: INFO [sshd] Ban 192.0.2.1',3)?.metadata.category).toBe('other');
  expect(parseFail2banLine(prefix+'filter [123]: INFO [sshd] Found 192.0.2.1 - 2026-02-30 16:00:00',3)?.metadata.category).toBe('other');
 });
 it('rejects invalid dates, arbitrary prefixes, multiline and oversize inputs',()=>{
  for(const record of [prefix.replace('12-31','02-30')+'filter [123]: INFO text',prefix.replace('fail2ban.','other.')+'filter [123]: INFO text',prefix+'filter [123]: INFO text\nnext',prefix+'filter [123]: INFO '+ 'x'.repeat(65536)])
   expect(parseFail2banLine(record,1)).toBeNull();
 });
});