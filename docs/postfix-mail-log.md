# Postfix Mail Log

Admite archivos nativos de Postfix, con prefijo syslog RFC 3164, RFC 5424 o fecha ISO seguida de host y etiqueta del proceso, además del día con cero inicial de postlogd. Se reconoce el nombre de servicio por defecto `postfix` y los procesos conocidos (`postfix/smtp`, `postfix/submission/smtpd`, etc.). No es un lector de journald JSON ni de archivos de correo con varios formatos mezclados: separa los registros antes de cargarlos.

## Datos interpretados

- Estados por intento de entrega `sent`, `deferred`, `bounced`: campos estructurados de Postfix, no texto libre de la respuesta remota.
- `expired` y `force-expired`: eventos explícitos de cola, separados de los intentos de entrega.
- `NOQUEUE: reject:` / `milter-reject:` y `reject_warning:` se cuentan por separado; avisos y errores según la severidad explícita.
- Proceso, host, PID, Queue ID, DSN, retraso y relay cuando aparecen en campos reconocidos; el resto se clasifica como otro registro.
- Fecha sin año o zona: literal, sin crear instante UTC; las fechas ISO con zona explícita se normalizan a UTC. El orden de los últimos registros es el orden físico del archivo.
- Los grupos permiten abrir el editor filtrado por el campo exacto, y se puede navegar a la línea original. Los rankings retienen hasta 500 grupos por campo y muestran hasta 12, indicando los registros no agrupados.
- Los contadores son eventos observados: un mismo Queue ID puede repetirse, representar varios destinatarios o reintentos. Un `sent` no acredita lectura del correo, y un rechazo no acredita un ataque ni confirma el estado actual de la cola.

## Exportación y privacidad

Los informes PDF (impresión del navegador), HTML, CSV y Markdown incluyen agregados de estados observados. Las exportaciones originales conservan la evidencia. La opción anonimizada solo incluye campos permitidos (instante explícito, severidad, estado, DSN, retraso y presencia de NOQUEUE) y descarta identificadores, remitentes, destinatarios, hosts, PID, relay, respuestas, URL, contexto y texto libre de diagnósticos; las líneas no interpretadas se omiten, no se vuelcan. No se envían archivos a un servicio remoto.

Ejemplo exclusivamente sintético: [postfix-mail-demo.txt](examples/postfix-mail-demo.txt). No contiene correo real.

## Formato de referencia

- [Postfix MAILLOG_README](https://www.postfix.org/MAILLOG_README.html)
- [Postfix DEBUG_README](https://www.postfix.org/DEBUG_README.html)
- [Postfix BACKSCATTER_README](https://www.postfix.org/BACKSCATTER_README.html)
- [Registro de entregas en el código de Postfix](https://github.com/vdukhovni/postfix/blob/master/postfix/src/global/log_adhoc.c)
- [Expiración de cola en el código de Postfix](https://github.com/vdukhovni/postfix/blob/master/postfix/src/qmgr/qmgr_active.c)
- [Formato de fecha del logger Postfix](https://github.com/vdukhovni/postfix/blob/master/postfix/src/util/msg_logger.c)