# LogLens

Analiza archivos de registro en el navegador. Los archivos se procesan localmente con Web Workers; no se suben a un servidor.

## Formatos compatibles

- **Squid Access (native)**: registros de proxy en formato nativo, etiquetas de resultado, códigos, bytes y duración, filtros y navegación física. [Guía](docs/squid-access.md).

- **ModSecurity v3 Audit JSON**: transacciones auditadas, mensajes de reglas, estados HTTP e interrupciones explícitas; editor e informe. [Guía](docs/modsecurity-v3-audit-json.md).
- **OpenSSH (sshd)**: resultados de autenticación y cierres explícitos, filtros y exportación anonimizada. [Guía](docs/openssh.md).
- **UFW Firewall**: registros nativos del kernel, acciones explícitas, protocolos, interfaces y puertos. [Guía](docs/ufw.md).
- **Windows Firewall (pfirewall.log)**: decisiones ALLOW/DROP, IPv4/IPv6, protocolos, puertos y editor con esquema nativo dinámico. [Guía](docs/windows-firewall.md).
- **Suricata EVE JSON**: eventos nativos NDJSON, alertas, prioridades, regla y veredicto, flujos correlacionados por `flow_id` exacto, editor e informe. [Guía](docs/suricata-eve-json.md).

- **AWS VPC Flow Logs**: registros v2, decisiones de red, contadores y calidad de captura. [Guía](docs/aws-vpc-flow.md).

- **Fail2ban**: coincidencias y acciones registradas por jail, con navegación física. [Guía](docs/fail2ban.md).
- **Postfix Mail Log**: estados de entrega, rechazos, errores y navegación por Queue ID. [Guía](docs/postfix-mail-log.md).
- **OpenVPN Community 2.6**: autenticación, eventos de conexión, errores TLS y navegación física. [Guía](docs/openvpn.md).

- **pfSense Filterlog**: CSV nativo con o sin encabezado Syslog; decisiones del cortafuegos, IPv4/IPv6, reglas, interfaces, protocolos, direcciones y puertos. [Guía](docs/pfsense-filterlog.md).

- **Linux Auditd**: registros nativos, agrupación por host e ID exactos, resultados observados y acceso a sus líneas físicas. [Guía](docs/linux-auditd.md).
- **AWS CloudTrail (JSON)**: exportación nativa Records, eventos por servicio y tipo de identidad, códigos de error explícitos, filtros y navegación por línea original. [Guía](docs/aws-cloudtrail.md).
- **PHP Error Log**: diagnósticos nativos de PHP, niveles explícitos, archivos y líneas de origen, trazas multilínea, actividad UTC y navegación física. [Guía](docs/php-error-log.md).

- **Elasticsearch Server JSON**: diagnósticos ECS nativos del servidor, agrupación por clúster, nodo, logger y excepción, gráfica UTC y navegación física. [Guía](docs/elasticsearch-server-json.md).

- **RabbitMQ / JSON log**: niveles nativos, dominios y PID Erlang, errores de conexión/canal observados y acceso a la línea original. [Guía](docs/rabbitmq-json.md).

- **HAProxy HTTP**: registro nativo httplog, fases de latencia, colas, frontends/backends/servidores, códigos HTTP y terminación con navegación exacta. [Guía](docs/haproxy-http.md).

- **MongoDB / JSON log**: niveles, componentes, contextos, consultas lentas observadas y navegación física del registro estructurado. [Guía](docs/mongodb-json.md).

- **Kubernetes CRI Logs**: fragmentos P/F, flujos y mensajes finalizados observados, UTC y navegación física. [Guía](docs/kubernetes-cri.md).

- **Docker JSON File**: salida stdout/stderr, actividad UTC, mensajes multilínea y editor. [Guía](docs/docker-json-file.md).

- **SQL Server ERRORLOG**: diagnósticos de Database Engine, severidad explícita, hora del servidor y acceso al editor. [Guía](docs/sql-server-errorlog.md).

- **Joomla**: prioridades, categorías, actividad UTC y navegación exacta al registro nativo. [Guía de importación](docs/joomla.md).

- **BIND 9 DNS queries**: dominios, tipos de registro, clientes, destino y banderas; no inferencia de respuestas. [Guía](docs/bind9-query.md).
- **Windows DHCP Server Audit (IPv4)**: actividad del servicio DHCP, direcciones y eventos de auditoría. [Guía](docs/windows-dhcp-audit.md).
- **Windows Event Log (XML)**: niveles, proveedores, canales, equipo, gráfica UTC y navegación al XML original. [Guía de importación](docs/windows-event-xml.md).

- **Redis Server**: texto nativo con niveles y roles explícitos, agrupación por PID, actividad en hora del servidor y acceso a la línea original. [Guía](docs/redis-server.md).
- **Syslog (RFC 3164 / 5424)**: registros de sistemas y servicios, clasificación por prioridad, host y facility, evolución UTC de los eventos con fecha absoluta y editor con filtros exactos. [Guía de importación](docs/syslog.md).

- **Nextcloud**: registro nativo `nextcloud.log`, errores por app y excepción, gráfica UTC y navegación por ID de petición. [Guía de importación](docs/nextcloud.md).

- **IIS Access (W3C)**: columnas #Fields dinámicas, subestados IIS, p95 y rutas lentas con acceso al editor. [Guía de importación](docs/iis-w3c.md).
- **FortiGate / FortiOS Traffic**: registros nativos key=value, acciones explícitas, políticas, interfaces y contadores exactos. [Guía y demo](docs/fortigate-traffic-dashboard.md).
- **Zeek Conn.log**: conexiones ASCII y JSON, estados, protocolos, tráfico, destinos, duración y navegación a líneas físicas. [Guía de importación](docs/zeek-conn.md).
- **Caddy Access Log (JSON)**: peticiones, 4xx/5xx, p95 estimado, desglose de rutas por dominio y acceso a la línea original. [Guía de importación](docs/caddy-access-json.md).
- **Traefik Access Log (JSON)**: peticiones HTTP con estados de cliente y proxy, p95 por servicio, filtros y acceso al original. [Guía de importación](docs/traefik-access-json.md).

- **Kubernetes Events (JSON)**: exportaciones de eventos del clúster con avisos por motivo, namespace y recurso, recuento de ocurrencias y enlaces al JSON original. [Guía de importación](docs/kubernetes-events.md).

- **PHP-FPM Slow Log**: trazas de peticiones lentas en PHP-FPM, con agrupación por pool, script y primer marco y acceso al archivo desde el editor. [Guía de importación](docs/php-fpm-slow.md).
- **Apache Error**: diagnóstico de Apache HTTP Server 2.4 en `error.log` o `error_log`, con filtros por nivel, módulo y código AH. [Guía de importación](docs/apache-error.md).
- **Nginx Error**: el registro de errores de Nginx, habitualmente `error.log`.
- **HTTP Access Common / Combined**: registros de peticiones HTTP de servidores como Apache o Nginx cuando usan estos formatos estándar, habitualmente `access.log`. Common registra el cliente, la solicitud, el código HTTP y los bytes; Combined añade `Referer` y `User-Agent`. Las fechas del dashboard HTTP se muestran en UTC.
- **Laravel / Monolog**: logs de texto de Laravel (por ejemplo, `storage/logs/laravel.log`). Cada excepción multilínea cuenta como un evento. El dashboard muestra los niveles y las excepciones agrupadas por clase, ruta y línea, con acceso a los registros y a sus trazas en el editor.
- **Docker Compose**: salida de Compose con prefijos de contenedor, marcas de tiempo y sin color. El dashboard muestra actividad por contenedor y abre las líneas originales en el editor.

- **Apache Tomcat / Catalina (JULI)**: formato de texto OneLineFormatter, niveles nativos, trazas Java, hora del servidor, dashboard y acceso a la línea original. [Guía](docs/tomcat-catalina.md).
- **Spring Boot / Logback**: formato estándar de texto, con trazas Java multilínea, dashboard de errores y avisos y navegación a las líneas originales.
- **Cloudflare HTTP Requests**: solicitudes HTTP de una zona exportadas por Logpush (`http_requests`). El dashboard separa los estados del edge y del origen, y permite abrir las solicitudes correspondientes en el editor.

- **PostgreSQL / JSON log**: formato nativo `jsonlog`, con dashboard, filtros por base de datos y SQLSTATE y acceso al SQL original.

- **MySQL / Error log**: registro de errores de MySQL 8.x en texto, con recuentos, rankings por código y subsistema, y acceso a la línea original.
- **MySQL / Slow Query Log**: registro nativo de consultas lentas en archivo, con SQL multilínea, ranking por tiempo acumulado y filtros en el editor.

- **systemd / Journal JSON**: exportación de `journalctl -o json`, con dashboard por servicio y arranque, y filtros en el editor. [Exportación y pruebas de volumen](docs/systemd-journal-json.md).

Importa un archivo de texto plano `.log` o `.txt`, un `.err` de MySQL o un `.json` nativo de PostgreSQL, MongoDB, RabbitMQ o Elasticsearch Server. LogLens detecta el formato por el contenido, no por el nombre. Analiza hasta 64 KiB y las primeras 50 líneas no vacías para detectarlo y luego procesa el archivo completo. Common y Combined pueden coexistir. Importa los registros de formatos distintos por separado: una mezcla reconocible en la muestra se rechaza; las líneas no interpretables fuera de la muestra se cuentan aparte. Para JSON, se admiten registros de Nextcloud, Cloudflare HTTP Requests, PostgreSQL `jsonlog`, MongoDB estructurado, RabbitMQ JSON, Elasticsearch Server JSON, ASP.NET Core JSON Console, systemd Journal JSON y los logs de acceso de Traefik y Caddy (un objeto por línea, no un array). El archivo `.json` admite PostgreSQL, MongoDB, RabbitMQ, Elasticsearch Server, Docker JSON File y Kubernetes Events o CloudTrail (estos dos como documentos JSON, no por líneas); Cloudflare se importa como `.log` o `.txt`. Nextcloud, ASP.NET Core (`AddJsonConsole()`), systemd Journal (`journalctl -o json`) y los logs de acceso JSON de Traefik y Caddy, así como MongoDB, RabbitMQ y Elasticsearch Server, también admiten `.jsonl` y `.ndjson`: deben contener un evento por línea, sin prefijos ni formato indentado. El importador procesa el archivo completo en el navegador y conserva hasta 25 registros de vista previa; puedes abrir el editor para buscar el mensaje o la excepción y filtrar por nivel, categoría o EventId. Los formatos personalizados y los archivos comprimidos no se admiten. En ASP.NET Core, el dashboard enlaza categorías y EventId al editor y solo grafica fechas con zona horaria explícita.

En HTTP Access puedes buscar y filtrar peticiones, pulsar el número de una fila para abrir su línea original o abrir el archivo completo en el editor. Estos formatos no incluyen por defecto la duración de las peticiones.

En Common y Combined, la actividad se puede acotar al período del archivo con los atajos y la barra de zoom. «Ver registros» abre solo las respuestas 5xx del pico en el editor. La distribución es del archivo completo: despliega una familia para ver los códigos realmente registrados y abrir un código exacto.

### Importar logs de Docker Compose

Desde la carpeta del proyecto Compose, exporta el log de los contenedores:

```sh
docker compose logs --timestamps --no-color > compose.log
```

En PowerShell, usa UTF-8 explícitamente para que la redirección no produzca un archivo UTF-16 en Windows PowerShell 5.1:

```powershell
docker compose logs --timestamps --no-color | Set-Content -Encoding utf8 compose.log
```

Importa `compose.log` en LogLens. No uses `--no-log-prefix`: el nombre del contenedor que aparece antes de `|` se utiliza para agrupar y filtrar. El editor muestra las líneas originales; las muy largas pueden aparecer como vista parcial sin modificar el archivo. Los mensajes de los contenedores pueden contener distintos formatos, pero el análisis se basa en el prefijo y la fecha que aporta Compose, no en esos formatos internos.

El dashboard cuenta líneas válidas, no fallos ni eventos de la aplicación. Muestra las fechas en UTC y detalla hasta 500 contenedores. Si el desglose es parcial, el total incluye las líneas válidas omitidas del listado y puedes buscarlas en el editor por nombre exacto de contenedor. Los archivos JSON del driver Docker `json-file` no son este formato.

### Importar Cloudflare HTTP Requests (Logpush)

1. En un trabajo de Logpush de la **zona**, elige el conjunto **HTTP Requests** (`http_requests`). Exporta un objeto JSON por línea (NDJSON), sin cambiar los nombres de los campos ni envolver los objetos en un array.
2. Descarga un archivo de la salida configurada. Si termina en `.gz`, descomprímelo primero. Guarda el NDJSON como texto UTF-8 con extensión `.log` o `.txt`; si ya lo tienes como `.ndjson` o `.jsonl`, cambia solo la extensión, no el contenido. Arrastra el archivo resultante a LogLens.
3. En el dashboard, revisa los estados del edge, el origen y la caché. Pulsa un recuento para abrir el editor filtrado o busca una petición por su Ray ID completo. Puedes cambiar a **Archivo completo** para ver el contexto sin perder la numeración original.

Para configurar el trabajo mediante la API, este fragmento muestra el conjunto de datos y los campos recomendados (no es un trabajo completo):

```json
{
  "dataset": "http_requests",
  "output_options": {
    "output_type": "ndjson",
    "timestamp_format": "rfc3339",
    "field_names": [
      "RayID",
      "EdgeStartTimestamp",
      "ClientRequestHost",
      "ClientRequestMethod",
      "ClientRequestURI",
      "ClientRequestPath",
      "EdgeResponseStatus",
      "OriginResponseStatus",
      "CacheCacheStatus"
    ]
  }
}
```

- **Campos requeridos:** `RayID`, `EdgeStartTimestamp`, `ClientRequestHost`, `ClientRequestMethod`, `EdgeResponseStatus` y al menos uno entre `ClientRequestURI` y `ClientRequestPath`. Incluye `ClientRequestURI` si necesitas conservar la consulta en el inspector. Se aceptan fechas RFC 3339 o Unix en nanosegundos, no Unix en segundos.
- **Origen y caché son opcionales:** `OriginResponseStatus: 0` significa que no hay un código HTTP de origen registrado, no que el origen devolviera un HTTP 0. Un campo ausente se muestra como **Sin dato**, separado de un cero explícito. Revisa el estado de caché antes de atribuir un 5xx al origen.
- **Alcance:** no se admiten otros conjuntos de Cloudflare, como los registros de Workers o los eventos de firewall. Antes de compartir un archivo, revisa si la URI contiene datos sensibles. LogLens lee el archivo en el navegador; no necesita tus credenciales de Cloudflare.

Consulta los [campos del conjunto HTTP Requests](https://developers.cloudflare.com/logs/logpush/logpush-job/datasets/zone/http_requests/) y las [opciones de salida de Logpush](https://developers.cloudflare.com/logs/logpush/logpush-job/log-output-options/).

### Importar logs de Spring Boot / Logback

Con el formato de texto estándar de Spring Boot, añade a `application.properties`:

```properties
logging.file.name=logs/spring.log
spring.output.ansi.enabled=never
```

Por defecto Spring Boot escribe en la consola. Si prefieres configurar solo un directorio con `logging.file.path=logs`, el archivo se llama `spring.log`. Consulta la [documentación oficial de logging de Spring Boot](https://docs.spring.io/spring-boot/reference/features/logging.html#features.logging.file-output).

Importa el archivo en UTF-8 como `.log` o `.txt`. Si está rotado y comprimido, descomprímelo primero. No se admiten JSON estructurado ni patrones personalizados; si conservas el prefijo de un contenedor Compose, el archivo se trata como Compose, no como Spring Boot.

- Una traza Java, incluidas sus causas, cuenta como un solo evento; el editor muestra la numeración original.
- El dashboard distingue avisos y errores, y sus rankings abren el editor filtrado por clase de excepción principal o logger. Las fechas con zona se normalizan a UTC; las que no traen zona se mantienen como hora del registro y se grafican por separado.
- La vista previa de trazas largas se recorta; usa **Archivo completo** para consultar el resto. La búsqueda también busca dentro de la traza.

Para reproducir el recorrido, genera muestras **sintéticas** en un directorio nuevo fuera del repositorio:

```powershell
node scripts/generate-spring-boot-fixtures.mjs ../spring-boot-fixtures
$env:LOGLENS_SPRING_FIXTURES = (Resolve-Path ../spring-boot-fixtures).Path
npm run test:run -- scripts/spring-boot-fixtures.test.mjs
Remove-Item Env:LOGLENS_SPRING_FIXTURES
```

El generador produce 180, 12.000 y 1.000.000 eventos (más líneas por las trazas), con un manifiesto de recuentos. El archivo corto permite revisar el dashboard; el intermedio incluye fechas sin zona, BOM y saltos CRLF; el grande sirve para probar carga y navegación. En cualquiera, busca `LOGLENS_SPRING_EOF_PROBE` para saltar al último error y abrir su causa en el inspector.

### Importar logs de PostgreSQL (`jsonlog`)

1. En PostgreSQL **15 o posterior**, habilita `logging_collector = on` y añade `jsonlog` a `log_destination` (por ejemplo, `log_destination = 'jsonlog'`). Cambiar `logging_collector` requiere reiniciar PostgreSQL; planifica el cambio si es un servidor en uso.
2. El archivo `current_logfiles` del directorio de datos indica la ruta activa del registro `jsonlog`. Utiliza una copia del registro, preferiblemente ya rotado. Descomprime primero si está comprimido.
3. Arrastra el archivo `.json` a LogLens. Debe contener **un objeto por línea**, no un array. No se admiten `csvlog`, `stderr` de PostgreSQL ni JSON genérico.

El dashboard distingue errores, avisos y líneas no interpretables. Pulsa una base de datos o un SQLSTATE para abrir los errores correspondientes en el editor. Los mensajes SQL y los diagnósticos conservan su numeración original. Una zona horaria abreviada que no se pueda resolver se muestra por separado, sin asumir que es UTC.

El ranking de consultas solo aparece si el archivo contiene mensajes nativos reconocibles con duración de ejecución. Por ejemplo, `log_min_duration_statement = 250ms` registra sentencias que alcanzan ese umbral; el ranking no representa todas las consultas. Los registros pueden incluir SQL, parámetros y otros datos sensibles. LogLens los procesa en tu equipo: no necesita conectarse a tu base de datos.

Consulta la [documentación oficial de PostgreSQL sobre logging](https://www.postgresql.org/docs/15/runtime-config-logging.html#RUNTIME-CONFIG-LOGGING-JSONLOG).

Para probar sin usar datos de un servidor, genera muestras **sintéticas** en un directorio nuevo:

```powershell
node scripts/generate-postgresql-fixtures.mjs ../postgresql-fixtures
$env:LOGLENS_POSTGRESQL_FIXTURES = (Resolve-Path ../postgresql-fixtures).Path
npm run test:run -- scripts/postgresql-fixtures.test.mjs
Remove-Item Env:LOGLENS_POSTGRESQL_FIXTURES
```

Las muestras contienen 200, 15.000 y 1.000.000 eventos válidos, más una línea vacía y una línea dañada cada una. La intermedia usa BOM y CRLF. Busca `LOGLENS_POSTGRESQL_EOF_PROBE` para localizar el último error, incluso en la muestra de carga.

### Importar logs de errores de MySQL

1. Usa el registro de errores **en texto** de MySQL 8.x (`log_sink_internal`). Si tienes acceso al servidor, `SHOW VARIABLES LIKE 'log_error';` indica dónde escribe MySQL. Si el destino es `stderr`, exporta solo las líneas de error nativas del servidor, sin prefijos de Compose ni mensajes del script de arranque.
2. Importa una copia del registro como `.err`, `.log` o `.txt`. Si está comprimido, descomprímelo primero. Una línea nativa contiene fecha y zona horaria, hilo, nivel, código `MY-…`, subsistema y mensaje.
3. En el dashboard, pulsa un código o subsistema para abrir los errores correspondientes en el editor. Los últimos errores abren su línea original y el gráfico normaliza las fechas a UTC.

El parser de errores no admite el formato legado de MySQL 5.x, MariaDB, el registro de errores JSON ni el General Query Log. El Slow Query Log usa un parser separado. Consulta el [formato oficial del registro de errores](https://dev.mysql.com/doc/refman/8.4/en/error-log-format.html).

Para probar sin utilizar datos de un servidor, genera muestras **sintéticas** en un directorio nuevo:

```powershell
node scripts/generate-mysql-fixtures.mjs ../mysql-fixtures
$env:LOGLENS_MYSQL_FIXTURES = (Resolve-Path ../mysql-fixtures).Path
npm run test:run -- scripts/mysql-fixtures.test.mjs
Remove-Item Env:LOGLENS_MYSQL_FIXTURES
```

Las muestras incluyen 200, 15.000 y 1.000.000 eventos válidos, más una línea vacía y una línea dañada cada una. La intermedia usa BOM, CRLF y fechas con offset. Busca `LOGLENS_MYSQL_EOF_PROBE` para localizar el último error, en la línea física 1.000.002 de la muestra de carga.

### Importar consultas lentas de MySQL

1. Usa una copia del **Slow Query Log** nativo de MySQL 8.0/8.4 escrito en `FILE` (por ejemplo `mysql-slow.log`). Arrástrala como `.log` o `.txt`; no es el `error.log` ni un volcado de la tabla `mysql.slow_log`.
2. El dashboard compara el **tiempo acumulado**, el máximo por consulta y las filas examinadas. Para investigar una consulta, abre su línea original o busca su SQL desde el editor.
3. LogLens analiza solo las sentencias que MySQL escribió en ese archivo; no son todas las consultas del servidor. Los archivos pueden incluir SQL con datos sensibles. Usa muestras sintéticas al compartir ejemplos.

[Formato, límites y verificación con un millón de eventos](docs/mysql-slow-query.md).

## Desarrollo

```sh
npm ci
npm run dev
npm run test:run
npm run lint
npm run build
npm run preview
```

[Pruebas de volumen de ASP.NET Core JSON Console](docs/aspnet-core-json-validation.md).

- [Exportación anonimizada local: reglas, alcance y límites](docs/anonymized-export.md)

[Tipos de informe personalizables](docs/custom-report-types.md): ejecutivo, técnico e incidentes con selección de secciones y salida original o redactada localmente.

- [Informe HTML interactivo sin conexión](docs/interactive-html-report.md): gráficos y tablas filtrables, original o redactado localmente.
