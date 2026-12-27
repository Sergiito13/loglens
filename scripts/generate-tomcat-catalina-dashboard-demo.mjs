import { writeFileSync } from 'node:fs';
const rows=[];
for(let i=0;i<200;i++){
  const t=new Date(Date.UTC(2026,11,27,9,0,i*12)).toISOString().slice(11,23);
  let level='INFO', thread='main', source='org.apache.catalina.startup.HostConfig.deployDirectory', message='Deployment of application directory completed';
  if(i>=50){thread='http-nio-8080-exec-'+(1+i%6);source='org.apache.catalina.core.ContainerBase.log';message='Application request processed';}
  if(i%11===0){level='WARNING';source='org.apache.tomcat.util.digester.SetPropertiesRule.begin';message='Property configuration not recognized';}
  const failure=(i>=80&&i<122&&i%2===0)||(i>=154&&i<170&&i%3===0);
  if(failure){level='SEVERE';source=i%3===0?'org.apache.catalina.core.StandardWrapperValve.invoke':'org.apache.coyote.AbstractProtocol$ConnectionHandler.process';message=i%3===0?'Servlet.service() for servlet [orders] threw exception':'Error processing request';}
  if(i===199){level='INFO';thread='Catalina-utility-1';source='org.apache.catalina.core.StandardContext.stopInternal';message='Stopping application context';}
  rows.push('27-Dec-2026 '+t+' '+level+' ['+thread+'] '+source+' '+message);
  if(failure)rows.push('\t'+(i%3===0?'java.lang.IllegalStateException: Orders service unavailable':'java.net.SocketTimeoutException: Read timed out'),'\t\tat com.example.orders.OrderService.load(OrderService.java:84)','\t\tat org.apache.catalina.core.ApplicationFilterChain.doFilter(ApplicationFilterChain.java:164)');
  if(i===150)rows.push('unrecognized demo line');
}
writeFileSync(process.argv[2]??'docs/examples/tomcat-catalina-dashboard-demo.log',rows.join('\n')+'\n');