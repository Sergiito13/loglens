# HAProxy HTTP nativo

LogLens admite el formato estándar de texto que genera HAProxy con la opción httplog (campos TR/Tw/Tc/Tr/Ta), sea el mensaje sin cabecera o el contenido de un archivo syslog RFC 3164/5424 con una aplicación haproxy. Guarda el archivo en UTF-8 como .log o .txt; descomprime el registro rotado antes de cargarlo. No se conectan servidores ni se necesitan credenciales.

Referencia del fabricante: [Introduction to HAProxy Logging](https://www.haproxy.com/blog/introduction-to-haproxy-logging), [Customizing HAProxy Log Formats](https://www.haproxy.com/blog/haproxy-log-customization) y [Encoding HAProxy logs](https://www.haproxy.com/blog/encoding-haproxy-logs-in-machine-readable-json-or-cbor).

Ejemplo sintético (dirección reservada para documentación):

    Dec 26 10:00:01 lb haproxy[123]: 192.0.2.11:12345 [26/Dec/2026:10:00:01.010] public~ web/srv2 1/100/3/900/1004 503 190 - - sH-- 12/8/6/2/+1 2/3 {test|header} "GET /api HTTP/1.1"

## Qué se analiza

- Estado HTTP registrado, separado de cualquier prioridad de syslog. El código 000 no es una respuesta HTTP.
- TR (recepción de petición), Tw (espera en cola), Tc (conexión), Tr (respuesta del servidor), Ta (tiempo activo de petición), en milisegundos. Una fase -1 no se ha medido; no se contabiliza como cero. Los valores con + son parciales, no duraciones o tamaños finales. No calculamos percentiles a partir de esos parciales.
- Frontend, backend, servidor (incluido <NOSRV>), terminación con sus cuatro caracteres, conexiones, reintentos, redistribución y colas. La terminación conserva el código original sin diagnosticar automáticamente saturación o caída.
- El reloj interno es hora de servidor sin zona. Si la cabecera RFC5424 aporta un instante, el inspector lo conserva por separado como recepción syslog, no como hora de la petición.
- La ruta resumida excluye query string; la línea física conserva el registro original. Los informes pueden incluir contexto del archivo, por lo que hay que revisar información sensible antes de compartirlos.
- El editor usa filtros exactos por frontend, backend, servidor, terminación y estado (p. ej. 503 o 5xx). Una mezcla de formatos detectada en la muestra se rechaza; líneas no reconocibles fuera de la muestra se cuentan como inválidas.

El p95 es un límite superior aproximado a partir de histogramas acotados, no un percentil exacto. Los grupos se limitan a 500 por dimensión, se muestran hasta 12 por ranking y se contabilizan aparte las entradas sin grupo por exceso de cardinalidad. Todos los totales incluyen el archivo completo. La vista previa se limita a 25 registros; el editor permite llegar a cualquier línea.

## Límites deliberados

No se admiten registros TCP, esquemas personalizados, JSON/CBOR, sockets Unix, logs sin la estructura HTTP completa ni el formato histórico con Tq/Tt (numéricamente indistinguible del actual si se eliminan sus nombres de campo). Si se exportan logs antiguos con la misma estructura, los tiempos internos no pueden distinguirse por su forma; para interpretar TR/Ta asegúrate de que la configuración origen usa el formato actual documentado.

## Pruebas

Los fixtures sintéticos ejercitan registros sin envoltura, RFC3164 y RFC5424, IPv4/IPv6, estados de terminación, temporización parcial y exportación Markdown. El ensayo de 50.000 registros usa el flujo de importación y la navegación hasta la última línea, sin enviar nada a la red.

    npm run test:run -- --maxWorkers=1 src/core/logs/parsers/haproxyHttp.parser.test.ts src/core/logs/analysis/haproxyHttpSummary.test.ts src/workers/haproxyHttpProcessing.worker.test.ts src/core/editor/haproxyHttpEditor.test.ts
