const common = {
  timestamp:'2026-01-03T09:12:10.123456+0100',
  flow_id:123456789, src_ip:'192.0.2.10', src_port:45000, dest_ip:'198.51.100.40', dest_port:443, proto:'TCP',
};
export const eveAlert = JSON.stringify({...common, event_type:'alert', app_proto:'tls',
  alert:{action:'allowed',gid:1,signature_id:9000001,rev:1,signature:'Synthetic suspicious TLS connection',category:'Synthetic policy',severity:1},
  verdict:{action:'drop'}});
export const eveFlow = JSON.stringify({...common,timestamp:'2026-01-03T09:12:14.000000+0100',event_type:'flow',app_proto:'tls',
  flow:{pkts_toserver:3,pkts_toclient:4,bytes_toserver:160,bytes_toclient:800}});
export const eveDns = JSON.stringify({...common,timestamp:'2026-01-03T09:12:11.000000+0100',flow_id:123456790,
  src_port:45001,dest_port:53,proto:'UDP',event_type:'dns',dns:{version:3,type:'request',id:130,queries:[{rrname:'synthetic.example',rrtype:'A'}]}});
export const eveBlocked = JSON.stringify({...common, timestamp:'2026-01-03T09:12:12.000000+0100',
  event_type:'alert',alert:{action:'blocked',gid:1,signature_id:9000002,signature:'Synthetic scan',category:'Synthetic reconnaissance',severity:2}});
export const eveSample = [eveAlert, '', eveDns, 'garbage', eveBlocked, eveFlow].join('\n');
