import fs from 'node:fs';
const base=Date.parse('2026-12-27T06:00:00Z'),rows=[];
for(let i=0;i<248;i++){
 const dt=new Date(base+i*26000).toISOString();
 const incident=(i>=42&&i<59)||(i>=122&&i<151)||(i>=210&&i<224);
 const backend=incident?(i<90?'orders':i<190?'media':'auth'):['web','orders','media','auth'][i%4];
 const status=incident?(i<90?404:i<190?503:504):i%37===0?0:200;
 const queue=incident&&i>=122&&i<151?40+(i%13)*15:i%7===0?3:0;
 const connect=status===0||status===503?-1:2+i%8;
 const response=status===0||status===503?-1:backend==='media'?100+i%31*30:8+i%29;
 const time=status===0?'-1':i%21===0?'+'+(queue+Math.max(0,connect)+Math.max(0,response)+5):String(queue+Math.max(0,connect)+Math.max(0,response)+5);
 const term=status===0?'cR--':status===503?'sC--':status===504?'sH--':'----';
 const retry=status===503?1+i%3:0;
 const route=backend==='web'?'/':backend==='media'?'/media/render':backend==='orders'?'/api/orders':'/session';
 rows.push('192.0.2.'+(10+i%12)+':'+(30000+i)+' [27/Dec/2026:'+dt.slice(11,23)+'] public '+backend+'/srv'+(i%2+1)+' 1/'+queue+'/'+connect+'/'+response+'/'+time+' '+String(status).padStart(3,'0')+' 512 - - '+term+' 13/5/4/2/'+retry+' '+(queue>10?i%6+1:0)+'/'+(queue>10?i%4+1:0)+' "GET '+route+' HTTP/1.1"');
}
rows.push('malformed synthetic line');
fs.writeFileSync(process.argv[2],rows.join('\n')+'\n');