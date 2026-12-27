import { writeFileSync } from 'node:fs';
const loggers=['com.example.orders.OrderService','com.example.orders.PaymentClient','com.example.orders.OrderController','com.example.orders.InventoryService','org.springframework.scheduling.TaskUtils','com.zaxxer.hikari.pool.HikariPool'];
const threads=['http-nio-8080-exec-1','http-nio-8080-exec-2','http-nio-8080-exec-3','scheduling-1','main','pool-1-thread-1'];
const exceptions=['java.lang.IllegalStateException','java.net.ConnectException','org.springframework.dao.QueryTimeoutException'];
const lines=[];
for (let i=0;i<220;i++) {
 const level=i%8===0?'ERROR':i%11===0?'WARN':i%19===0?'TRACE':i%5===0?'DEBUG':'INFO';
 const logger=level==='ERROR'&&i%3===0?loggers[1]:loggers[i%loggers.length];
 const thread=threads[i%threads.length];
 const instant=new Date(Date.UTC(2026,11,27,8,i*2)).toISOString();
 const stamp=i%17===0?instant.slice(0,-1).replace('T',' '):instant;
 lines.push(stamp+' '+level+' 42 --- [orders-demo] ['+thread+'] '+logger+' : '+(level==='ERROR'?'Synthetic operation failed':level==='WARN'?'Synthetic retry scheduled':'Synthetic activity completed'));
 if(level==='ERROR'&&i%16===0){lines.push(exceptions[(i/16)%exceptions.length]+': Synthetic cause','\tat com.example.orders.OrderService.place(OrderService.java:42)','Caused by: java.io.IOException: Synthetic detail','\tat com.example.orders.PaymentClient.call(PaymentClient.java:28)');}
 if(i===51)lines.push('malformed synthetic line');
}
writeFileSync(new URL('../docs/examples/spring-boot-dashboard-demo.log',import.meta.url),lines.join('\n')+'\n');
