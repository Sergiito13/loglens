# Zeek Conn.log

Importa conn.log en ASCII (cabeceras dinámicas #separator, #path, #fields y #types; variantes #empty_field y #unset_field) o JSON por línea. Se admiten las extensiones habituales .log, .txt, .json, .jsonl y .ndjson; descomprime previamente los archivos rotados .gz. No se interpreta dns.log, ssl.log ni http.log como Conn::Info.

El parser exige la tupla origen/respuesta, UID y timestamp UNIX con segundos fraccionarios, protocolo y al menos un campo específico de conexiones. Los metadatos de cabecera no son eventos y las líneas sin esquema válido se cuentan como no interpretadas. Los datos no salen del navegador.

- Estados SF, S0, REJ, RSTO/RSTR y parciales se muestran como **observaciones de conexión**, no como alertas IDS ni errores de aplicación. Se muestra por separado un estado ausente o desconocido.
- Bytes de payload y paquetes son sumas de contadores presentes; valor cero y ausencia no son equivalentes. Las sumas de enteros representables se mantienen exactas como BigInt y el dashboard muestra unidades legibles. La duración es de conexión, no latencia de respuesta; p95 es estimado con histograma.
- Un puerto ICMP significa tipo (origen) o código (respuesta). El servicio se conserva tal como Zeek lo registró.
- Rankings limitados a 512 claves por dimensión y marcados como parciales si se excede ese límite. Se agregan todos los registros válidos, aunque solo se retenga una vista previa del archivo.
- Los KPIs y filas abren los filtros del editor sobre el fichero original; las conexiones más largas saltan a la línea física real. Las inspecciones ASCII recuperan el esquema vigente, con un límite de 1024 cambios.
- El informe Markdown usa los totales del archivo, sin inferir ataques.

Demo sintética (RFC 5737 / RFC 3849, no tráfico de terceros): `docs/examples/zeek-conn-dashboard-demo.log`; regeneración `node scripts/generate-zeek-conn-dashboard-demo.mjs`.

Documentación de referencia: [Zeek conn.log](https://docs.zeek.org/en/current/reference/logs/conn.html), [Conn::Info](https://docs.zeek.org/en/current/scripts/base/protocols/conn/main.zeek.html), [Log files](https://docs.zeek.org/en/current/reference/zeekscript/log-files.html).
