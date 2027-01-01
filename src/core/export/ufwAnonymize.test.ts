import { expect,it } from 'vitest';
import { prepareExport } from './anonymize';
it('projects only bounded UFW fields and omits malformed records, without leaking network or host identifiers',async()=>{
 const payload='IN=secret-interface OUT= MAC=02:aa:bb:cc:dd:ee SRC=192.0.2.1 DST=198.51.100.2 LEN=60 PROTO=TCP SPT=1234 DPT=443 SYN PRIVATE=secret-value';
 const first='2027-01-01T10:00:00+02:00 secret-host kernel: [UFW BLOCK] '+payload;
 const second='[UFW AUDIT] '+payload.replace('PROTO=TCP','PROTO=secret-protocol');
 const malformed='malformed private-value 192.0.2.999';
 const file=new File([first+'\r\n'+second+'\r\n'+malformed+'\r\n'],'private-file.log');
 for(const source of [{kind:'file' as const,file,format:'ufw'},{kind:'rows' as const,format:'ufw',rows:[first,second,malformed].map((text,index)=>({number:index+1,text}))}]){
  const projected=await prepareExport(source);
  expect(projected.lines).toBe(3);
  const rows=projected.text.trim().split(/\r?\n/u);
  expect(JSON.parse(rows[0])).toMatchObject({timestamp:'2027-01-01T08:00:00.000Z',action:'BLOCK',protocol:'TCP',ipVersion:4,destinationPort:443,length:60});
  expect(JSON.parse(rows[1])).toMatchObject({timestamp:null,action:'AUDIT',protocol:null});
  expect(rows[2]).toBe('[Registro no interpretado omitido]');
  expect(projected.counts.omitted).toBe(3);
  for(const secret of ['secret-interface','02:aa:bb:cc:dd:ee','192.0.2.1','198.51.100.2','secret-host','secret-value','secret-protocol','private-value','192.0.2.999','private-file'])expect(projected.text).not.toContain(secret);
 }
 expect(await file.text()).toContain('secret-host');
});
