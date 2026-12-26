# Apache Tomcat / Catalina (JULI)

LogLens admite el formato de texto **JULI OneLineFormatter** de Apache Tomcat (por ejemplo `catalina.YYYY-MM-DD.log` y `localhost.YYYY-MM-DD.log`, o una copia de `catalina.out` cuando contiene ese formato). Se procesa localmente en el navegador; no se consulta ni modifica el servidor.

## Contrato de importación

- Usa una copia descomprimida, en UTF-8. El selector admite `.log`, `.txt`, `catalina.out` y rotaciones numéricas de este último.
- El registro nativo tiene fecha inglesa `dd-MMM-yyyy HH:mm:ss.SSS`, nivel JULI, hilo entre corchetes, clase y método de origen separados por un punto y mensaje. Ejemplo **sintético**:

  ```text
  13-Dec-2026 10:11:12.123 INFO [main] org.apache.catalina.startup.VersionLoggerListener.log Servidor iniciado
  13-Dec-2026 10:11:13.234 SEVERE [http-nio-8080-exec-1] org.apache.catalina.core.StandardWrapperValve.invoke Petición fallida
      java.lang.IllegalStateException: Rechazada
          at com.example.Payment.run(Payment.java:42)
      Caused by: java.net.ConnectException: Conexión rechazada
          ... 5 more
  ```

- El detector necesita al menos una clase de origen de Tomcat reconocible en la muestra (Catalina, Coyote, Tomcat, Jasper, Naming o JULI) además de los encabezados compatibles. No basta una excepción Java genérica ni el nombre del archivo. Otros registros con el mismo formato y origen de aplicación pueden convivir en el archivo detectado.
- No se interpretan access logs, JSONFormatter, JUL SimpleFormatter, los prefijos de Compose ni configuraciones personalizadas de fecha/idioma. Los accesos HTTP estándar tienen un analizador independiente. No mezcles formatos en la misma importación; las líneas no reconocidas se contabilizan aparte.
- JULI registra la clase/método de origen; no equivale necesariamente al nombre del logger. Los niveles se conservan (`SEVERE`, `WARNING`, `INFO`, `CONFIG`, `FINE`, `FINER`, `FINEST`). Solo `SEVERE` se contabiliza como error; una traza no modifica esa clasificación.
- La fecha predeterminada no trae zona horaria. La gráfica y los informes mantienen el reloj del archivo y no suponen UTC ni la zona del navegador.

## Eventos y navegación

Cada encabezado inicia un evento. Una traza Java reconocible y con sangría se adjunta únicamente al evento inmediatamente anterior; las líneas sin sangría, en blanco o no reconocidas cierran esa secuencia. Se conservan las líneas originales, y no se adivina texto de una excepción desconocida. Las trazas no cuentan como errores adicionales.

El procesamiento usa una vista previa de hasta 25 eventos y 32 KiB de traza por evento, sin modificar los totales ni el rango de líneas físicas. El dashboard muestra eventos, errores, avisos, trazas, gráfica y rankings de clases principales de excepción y clases de origen. Se limitan a 10 grupos visibles y 512 identidades por ranking; se avisa si eventos no entraron en el conjunto. El editor recupera el evento y su traza del archivo original; los filtros exactos por nivel, clase o excepción y la búsqueda por mensaje, método, hilo o traza apuntan a la línea del encabezado. La búsqueda funciona incluso más allá del límite de vista previa.

El informe Markdown usa los mismos agregados de todo el archivo, contexto de la línea original y datos específicos de Catalina. Revisa mensajes, rutas, nombres internos y trazas antes de compartir un informe.

## Fuentes oficiales

- [Logging in Tomcat](https://tomcat.apache.org/tomcat-10.1-doc/logging.html)
- [OneLineFormatter API](https://tomcat.apache.org/tomcat-10.1-doc/api/org/apache/juli/OneLineFormatter.html)
- [Implementación de OneLineFormatter](https://github.com/apache/tomcat/blob/10.1.x/java/org/apache/juli/OneLineFormatter.java)

Las fixtures de pruebas son sintéticas. Se verifican detección cruzada de Spring Boot y HTTP access, parser, procesamiento por fragmentos, 50.000 eventos, dashboard, navegación con el worker real y generación de informe. No se conectó un Tomcat ni se usaron logs de terceros.
