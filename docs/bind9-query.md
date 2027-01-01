# BIND 9 DNS queries

Importa texto nativo de la categoría **queries** de BIND 9.18/9.20 con el identificador de cliente, dirección y puerto, nombre de consulta, clase, tipo, banderas y dirección de destino (IPv4 o IPv6). También se admite la extensión ECS y la vista cuando consta. Se admiten timestamp clásico de BIND, ISO8601 y líneas sin fecha; sin zona explícita se conserva la hora literal. No se asigna la zona del navegador.

Referencia: [ISC BIND 9 Administrator Reference Manual, categoría queries](https://bind9.readthedocs.io/en/stable/reference.html#category). Ejemplo sintético: [bind9-queries-demo.log](examples/bind9-queries-demo.log). Los ejemplos usan nombres reservados y direcciones de documentación.

- Consultas registradas, tipos, nombres literales, clientes y destino observado; indicadores TCP, Recursion Desired y ECS. No se deduplican identidades ni variantes DNS.
- Rankings de hasta ocho valores entre los primeros 512 distintos retenidos por campo; exceso explícitamente parcial. Filtrar abre el editor y conserva el número físico de línea.
- No se interpretan respuestas, NXDOMAIN, SERVFAIL, latencia, caché, bloqueos ni ataques: requieren otras fuentes. No realiza consultas DNS ni tráfico saliente.
- Se rechazan líneas incompletas/no reconocidas y se conservan en el archivo original. Alcance: archivos de texto dedicados; syslog con prefijos, respuestas, query-errors, dnstap binario, variantes no documentadas y nombres con paréntesis o espacios literales no se soportan.
- El informe comparte solo contadores y alcance; exportar en modo anónimo omite nombres DNS, IP, puertos, ECS, vista y texto original, incluyendo líneas malformadas. Conserva exclusivamente la fecha e indicadores booleanos de la consulta. Revisar siempre antes de compartir.
