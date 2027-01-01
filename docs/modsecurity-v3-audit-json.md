# ModSecurity v3 Audit JSON

Importa el JSON de auditoría serial de libmodsecurity v3: un objeto completo
por línea física, en .log, .txt, .json, .jsonl o .ndjson. El código de origen
usa YAJL con salida compacta y añade un salto de línea. La configuración de
referencia es `SecAuditLogType Serial` y `SecAuditLogFormat JSON`; no se
requiere cambiar ningún servidor ni subir registros. El formato JSON requiere
que ModSecurity se haya compilado con YAJL.

## Alcance

- Identificación estructural de `transaction` con los siete campos de la
  parte A (IPs, puertos, fecha, identificadores de servidor y transacción).
- Captura opcional de método HTTP estándar, estado HTTP 100–599, mensajes
  válidos, IDs de regla numéricos y severidad registrada 0–7 (0 es la
  más alta). Una transacción puede incluir múltiples reglas y severidades;
  las distribuciones cuentan una transacción por clave, no una amenaza.
- Los mensajes ausentes y la ausencia de `is_interrupted` son datos no
  disponibles, no cero ni falso. La interrupción explícita es independiente
  de los mensajes o del estado HTTP. Un 403 no prueba un bloqueo WAF, ni una
  regla prueba un ataque, ni una interrupción determina qué regla la causó.
- `time_stamp` tiene formato de reloj de origen sin zona horaria. Se conserva
  la hora local registrada, sin convertir a UTC ni asignar zona del navegador.
- El editor abre las líneas físicas del archivo original, permite filtros
  exactos por ID de regla, severidad, IP cliente, método, estado e interrupción.
  Los rankings mantienen hasta 500 claves por dimensión y muestran ocho;
  el filtro vuelve a leer todo el archivo, incluso claves fuera de ranking.
- Los informes Markdown/PDF (técnico, ejecutivo, incidentes) y CSV de métricas
  cuentan solo observaciones; no reinterpretan severidad como error de aplicación.
- No se copian URI, cuerpos, cabeceras, texto de mensajes, datos o referencias
  de coincidencias a la analítica ni a los informes. Incluso las filas inválidas
  se omiten de la vista previa analítica. La exportación anonimizada de editor
  conserva solo una proyección fija de fecha, HTTP e interrupción y número de
  mensajes, reemplazando las filas inválidas. No es un archivo de auditoría
  nativo reimportable. Los originales contienen datos potencialmente sensibles;
  el usuario debe revisar antes de compartir.

No compatible con el formato Native textual por delimitadores, ModSecurity v2,
documentos JSON embellecidos, arrays ni índices Concurrent. Se aplican límites
generales de LogLens: detección en muestra inicial de 64 KiB, eventos de hasta
1 MiB por línea y exportación anonimizada de hasta 4 MiB. Una primera línea
más grande que la muestra puede no detectarse. No se contacta con el WAF.

## Ejemplo

[modsecurity-v3-audit-demo.json](examples/modsecurity-v3-audit-demo.json)
contiene solo datos sintéticos, direcciones reservadas para documentación y
transacciones con y sin los campos opcionales.

## Referencias oficiales

- [Reference Manual v3.x](https://github.com/owasp-modsecurity/ModSecurity/wiki/Reference-Manual-%28v3.x%29), directivas SecAuditLogFormat, SecAuditLogType, SecAuditLogParts y severity.
- [Implementación de Transaction::toJSON en v3/master](https://github.com/owasp-modsecurity/ModSecurity/blob/v3/master/src/transaction.cc), objeto transaction, campos obligatorios/opcionales y final de línea.
- [Escritor serial v3](https://github.com/owasp-modsecurity/ModSecurity/blob/v3/master/src/audit_log/writer/serial.cc), selección JSON frente a formato Native.
- [Ejemplo en el repositorio oficial, v3.0.8](https://github.com/owasp-modsecurity/ModSecurity/issues/3100): registros sin is_interrupted, admitidos como dato ausente.
