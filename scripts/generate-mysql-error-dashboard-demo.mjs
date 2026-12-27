import {writeFileSync} from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T09:00:00Z');
function add(sec,thread,level,code,subsystem,message){
 const stamp=new Date(base+sec*1000).toISOString().replace('.000Z','.000123Z');
 rows.push(stamp+' '+thread+' ['+level+'] ['+code+'] ['+subsystem+'] '+message);
}
add(0,0,'System','MY-010116','Server','Synthetic MySQL Server 8 startup (demo).');
add(1,1,'System','MY-013576','InnoDB','InnoDB initialization has started.');
add(2,1,'System','MY-013577','InnoDB','InnoDB initialization has ended.');
add(3,0,'Warning','MY-010068','Server','CA certificate demo-ca.pem is self signed.');
add(4,0,'System','MY-010931','Server','Synthetic server ready for connections.');
for(let i=1;i<=180;i++){
 const sec=i*20;
 add(sec,1,'Note','MY-012592','InnoDB','Synthetic background engine activity.');
 if(i>=30&&i<=45) add(sec+1,19,'Error','MY-010015','Repl','GTID metadata table mysql.gtid_executed unavailable (synthetic).');
 if(i>=70&&i<=80) add(sec+2,1,'Error','MY-012592','InnoDB','Synthetic InnoDB storage write failure.');
 if(i>=100&&i<=115) add(sec+3,27,'Warning','MY-012592','InnoDB','Synthetic InnoDB delayed I/O warning.');
 if(i>=145&&i<=151) add(sec+4,0,'Error','MY-010013','Server','Synthetic write failure for demo-general.log.');
}
add(3607,0,'System','MY-010116','Server','Synthetic second start after maintenance.');
add(3608,1,'System','MY-013576','InnoDB','InnoDB initialization has started.');
add(3609,1,'System','MY-013577','InnoDB','InnoDB initialization has ended.');
add(3610,0,'System','MY-010931','Server','Synthetic server ready for connections.');
writeFileSync(process.argv[2]??'docs/examples/mysql-error-dashboard-demo.err',rows.join('\n')+'\n');
console.log(rows.length+' synthetic records');