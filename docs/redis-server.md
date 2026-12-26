# Redis Server — registro de texto nativo

Importa una copia de un archivo de Redis Server (.log o .txt) en UTF-8. El
formato se detecta por el contenido, no por el nombre. Si es un archivo
rotado con otra extensión, copia o renombra a .log antes de importarlo;
descomprime previamente los archivos comprimidos. El análisis se ejecuta
en el navegador: no conecta con Redis ni modifica su configuración.

Ejemplo sintético: [redis-server.example.log](samples/redis-server.example.log).

## Contrato del formato

El registro normal de redis-server contiene un PID decimal seguido de
un rol, fecha del servidor con mes inglés, milisegundos, marca de nivel y
mensaje. La fecha no contiene zona horaria: se conserva como hora del archivo.
No es equivalente a UTC ni se convierte a la zona del navegador.

| Marca | Nivel |
| --- | --- |
| `.` | DEBUG |
| `-` | VERBOSE |
| `*` | NOTICE |
| `#` | WARNING |

Roles: M (principal), S (réplica), C (proceso hijo), X (Sentinel).
Se conserva el código presente en cada línea; no se infieren cambios de rol,
reinicios ni estado actual de un proceso. Un WARNING es un aviso Redis,
aunque el texto pueda describir un fallo. El protocolo no tiene nivel ERROR
independiente y las palabras del mensaje no alteran su nivel.

El dashboard muestra recuentos completos por nivel y rol, actividad en
hora del servidor, agrupación por PID y diez avisos recientes por posición en
el archivo. Los grupos PID están limitados a 500 y se muestran como máximo
12; los registros omitidos por cardinalidad entran en los totales. Todos los
filtros y los avisos abren el editor del archivo original, con sus líneas físicas.
El informe Markdown compartido conserva los cuatro niveles y el recuento de avisos.

Las líneas sin el prefijo completo (incluidas las salidas raw de diagnósticos
de caída y los mensajes con prefijo signal-handler, que no contienen rol ni
marca de nivel) no se interpretan ni se unen a registros adyacentes. El
detector exige el umbral habitual de coincidencias y rechaza mezclas
reconocidas con Syslog, Docker JSON, CRI u otros formatos. No admite
SLOWLOG, MONITOR, syslog encapsulado, locales con mes distinto, métricas INFO,
ni registros sin rol de versiones antiguas de Redis.

## Fuentes oficiales

- [Redis Server: implementación de serverLogRaw en server.c (Redis 7.4)](https://github.com/redis/redis/blob/7.4/src/server.c).
- [Redis: configuración del nivel de registro y distinción de SLOWLOG](https://redis.io/tutorials/operate/redis-at-scale/observability/).

Las pruebas usan únicamente datos sintéticos; no contienen logs de terceros.
