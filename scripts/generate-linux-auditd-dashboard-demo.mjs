import { writeFileSync } from 'node:fs';
const primary=[],secondary=[];
const paths=['/srv/demo/catalog.txt','/srv/demo/settings.txt','/srv/demo/status.txt'];
const executables=['/srv/demo/reader','/srv/demo/worker','/srv/demo/health'];
const stamps=[];
for(let i=0;i<180;i++){
 const sec=Math.floor(Date.UTC(2026,11,27,8,i*2)/1000);
 const id=sec+'.123:'+(100+i%30);
 const host=i%11===0?'':i%3===0?'node=demo-b ':'node=demo-a ';
 const prefix=(type)=>host+'type='+type+' msg=audit('+id+'): ';
 const avcOnly=i%13===0;
 if(avcOnly){primary.push(prefix('AVC')+'avc: '+(i%2===0?'denied':'granted')+' { read } for name="synthetic.txt"');}
 else{
   const success=i%9===0?'no':'yes',process=executables[i%3];
   const identity=i%7===0?'':'arch=c000003e syscall='+String(i%3)+' ';
   primary.push(prefix('SYSCALL')+identity+'success='+success+' auid='+(i%17===0?'4294967295':String(1000+i%3))+' uid='+(i%19===0?'0':String(1000+i%3))+' comm="'+process.split('/').at(-1)+'" exe="'+process+'"');
   secondary.push(prefix('PATH')+'item=0 name="'+paths[i%3]+'"');
   if(i%11===0)secondary.push(prefix('AVC')+'avc: denied { read } for name="synthetic.txt"');
 }
 stamps.push(id);
}
primary.splice(37,0,'malformed synthetic record');
const lines=[...primary,...secondary];
writeFileSync(new URL('../docs/examples/linux-auditd-dashboard-demo.log',import.meta.url),lines.join('\n')+'\n');
console.log(JSON.stringify({physicalLines:lines.length,events:stamps.length}));
