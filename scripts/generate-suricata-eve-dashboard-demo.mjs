import {writeFileSync} from 'node:fs';
const rows=[];
const signatures=[
  {id:9000001,signature:'DEMO · Unusual outbound connection',category:'Synthetic policy',severity:1},
  {id:9000002,signature:'DEMO · Connection scan threshold',category:'Synthetic reconnaissance',severity:2},
  {id:9000003,signature:'DEMO · Unexpected protocol response',category:'Synthetic protocol',severity:3},
  {id:9000004,signature:'DEMO · Policy rule matched',category:'Synthetic policy',severity:2},
];
const date=(i,offset)=>new Date(Date.UTC(2026,11,29,8,0,i*17+offset)).toISOString();
for(let i=0;i<140;i++){
  const flow_id=770000000+i;
  const proto=i%4===0?'UDP':'TCP';
  const base={timestamp:date(i,0),flow_id,src_ip:'192.0.2.'+(10+i%6),src_port:44000+i,dest_ip:'198.51.100.'+(20+i%5),
    dest_port:proto==='UDP'?53:i%3===0?80:443,proto};
  const event_type=proto==='UDP'?'dns':base.dest_port===80?'http':'tls';
  const native=event_type==='dns'?{version:3,type:'request',id:130+i,queries:[{rrname:'demo.example',rrtype:'A'}]}:
    event_type==='tls'?{sni:'demo.example',version:'TLS 1.3'}:{http_method:'GET',hostname:'demo.example',url:'/health',status:200};
  rows.push({...base,event_type,[event_type]:native,app_proto:event_type});
  // Intentional synthetic incident bursts and normal alert baseline.
  if(i%11===0||(i>=38&&i<59&&i%2===0)||(i>=97&&i<115&&i%2===1)){
    const sig=i>=38&&i<59?signatures[0]:i>=97&&i<115?signatures[1]:signatures[i%4];
    const action=i%3===0?'blocked':'allowed';
    const {id,...body}=sig;
    rows.push({...base,timestamp:date(i,3),event_type:'alert',app_proto:event_type,
      alert:{...body,action,gid:1,signature_id:id,rev:1},
      verdict:{action:i%5===0?'drop':action==='blocked'?'drop':'alert'}});
  }
  if(i%29===0)rows.push({...base,timestamp:date(i,5),event_type:'anomaly',anomaly:{type:'stream',event:'DEMO_UNEXPECTED_SEQUENCE'}});
  rows.push({...base,timestamp:date(i,8),event_type:'flow',app_proto:event_type,
    flow:{pkts_toserver:5+i%20,pkts_toclient:7+i%30,bytes_toserver:900+i*2,bytes_toclient:1400+i*5,state:'closed'}});
  if(i%35===0)rows.push({timestamp:date(i,9),event_type:'stats',stats:{uptime:120+i*17,capture:{kernel_packets:1100+i*80}}});
}
const lines=rows.map(row=>JSON.stringify(row));
lines.splice(150,0,'synthetic invalid EVE line');
writeFileSync(process.argv[2]??'docs/examples/suricata-eve-dashboard-demo.json',lines.join('\n')+'\n');
