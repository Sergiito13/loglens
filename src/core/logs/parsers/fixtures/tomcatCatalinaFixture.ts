export const catalinaInfo = '13-Dec-2026 10:11:12.123 INFO [main] org.apache.catalina.startup.VersionLoggerListener.log Servidor iniciado';
export const catalinaError = '13-Dec-2026 10:11:13.234 SEVERE [http-nio-8080-exec-1] org.apache.catalina.core.StandardWrapperValve.invoke Petición fallida';
export const catalinaWarning = '13-Dec-2026 10:11:14.345 WARNING [main] org.apache.tomcat.util.digester.SetPropertiesRule.begin Propiedad desconocida';
export const catalinaTrace = [
  '\tjava.lang.IllegalStateException: Rechazada',
  '\t\tat com.example.Payment.run(Payment.java:42)',
  '\tCaused by: java.net.ConnectException: Conexión rechazada',
  '\t\t... 5 more',
];
export const catalinaFixture = [catalinaInfo, catalinaError, ...catalinaTrace, catalinaWarning].join('\n');
