import {writeFileSync} from 'node:fs';
const rows=[];
for(let i=0;i<240;i++){
  const time=new Date(Date.UTC(2026,11,27,9,0,i*12)).toISOString();
  let domain='rabbitmq.connection',mod='rabbit_reader',level='info',msg='accepting AMQP connection';
  if(i%4===0){domain='rabbitmq.queue';mod='rabbit_amqqueue';msg='queue process started';}
  if(i%5===0){domain='rabbitmq.channel';mod='rabbit_channel';msg='channel opened';}
  if(i%17===0){domain='rabbitmq.resource';mod='rabbit_alarm';level='warning';msg='memory high watermark warning';}
  if(i>=80&&i<122&&i%2===0){domain='rabbitmq.connection';mod='rabbit_reader';level='error';msg='closing AMQP connection: client unexpectedly closed TCP connection';}
  if(i>=160&&i<190&&i%3===0){domain='rabbitmq.channel';mod='rabbit_channel';level='error';msg='channel operation failed: requested queue not found';}
  if(i===172){domain='rabbitmq.queue';mod='rabbit_amqqueue';level='critical';msg='queue process terminated unexpectedly';}
  if(i===232){domain='rabbitmq.channel';mod='rabbit_channel';level='error';msg='channel operation failed: delivery acknowledgement timed out';}
  if(i===239){domain='rabbitmq.connection';mod='rabbit_reader';level='error';msg='connection closed unexpectedly';}
  const record={time,level,msg,pid:'<0.'+(800+i%9)+'.0>',domain,mfa:[mod,'handle_event',2],file:mod+'.erl',line:100+i%30};
  if(i%53===0)delete record.domain;
  rows.push(JSON.stringify(record));
  if(i===150)rows.push('invalid demo line');
}
writeFileSync(process.argv[2]??'docs/examples/rabbitmq-dashboard-demo.log',rows.join('\n')+'\n');