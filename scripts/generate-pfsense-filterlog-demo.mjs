import { writeFileSync } from 'node:fs';

const rows = [];
const source4 = ['192.0.2.11','192.0.2.15','192.0.2.23','198.51.100.40','198.51.100.41','203.0.113.18'];
const destination4 = ['198.51.100.53','203.0.113.21','192.0.2.70','192.0.2.71'];
const interfaces = ['igb0','igb1','vlan20','vlan40'];
for (let i=0;i<320;i++) {
  const peak=i>=80&&i<176;
  const minute=i<80?i:peak?80+Math.floor((i-80)/8):100+i-176;
  const ip6=i%7===0;
  let action=peak&&i%3!==0?'block':i%11===0?'block':'pass';
  if(i%53===0)action='reject'; // demonstration of an explicit decision, not inferred
  if(i%97===0)action='unkn(5)';
  const useTcp=i%5!==0;
  const protocol=useTcp?'tcp':'udp';
  const port=peak?[22,445,3389][i%3]:[443,53,80,123,993][i%5];
  const rule=action==='block'?12:action==='reject'?19:7+i%3;
  const common=[rule,'','',1700000000+rule,interfaces[peak?0:i%4],i%29===0?'bad-offset':'match',action,peak?'in':i%2===0?'in':'out',ip6?6:4];
  const network=ip6?['0x00','0x00000',64,protocol,useTcp?6:17]:['0x0','',48+i%17,100+i,0,'DF',useTcp?6:17,protocol];
  const src=ip6?'2001:db8:20::'+(1+i%6):source4[peak?3:i%source4.length];
  const dst=ip6?'2001:db8:30::'+(1+i%3):destination4[i%destination4.length];
  const payload=[...common,...network,useTcp?60:76,src,dst,49152+i,port,useTcp?0:48,...(useTcp?['S',10000+i,'',64240,'','mss']:[])].join(',');
  const timestamp=new Date(Date.UTC(2026,11,29,8,minute, i%8*5)).toISOString();
  rows.push(i%31===0?'Dec 29 08:15:05 filterlog: '+payload:
    '<134>1 '+timestamp+' gw.example filterlog 582 - - '+payload);
}
rows.splice(55,0,'<134>1 2026-12-29T08:50:00Z gw.example filterlog 582 - - 12,,,1700000012,igb0,match,block,in,4,0x0');
rows.push('Registro sintético truncado: ejemplo no interpretable');
writeFileSync(new URL('../docs/examples/pfsense-filterlog-dashboard-demo.log',import.meta.url),rows.join('\n')+'\n');
