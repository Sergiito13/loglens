# RabbitMQ / JSON log

LogLens analiza registros del broker con el [formateador JSON nativo de RabbitMQ](https://www.rabbitmq.com/docs/logging#json-logging) y su [mapeo por defecto](https://www.rabbitmq.com/docs/logging#json-field-mapping). No necesita acceso al broker ni credenciales.

Para un nodo ya administrado por ti, habilita la salida de archivo en JSON mediante la opción documentada `log.file.formatter = json` en la configuración habitual. Exporta una copia de texto UTF-8 que contenga un objeto JSON por línea. Se admiten `.log`, `.txt`, `.json`, `.jsonl`, `.ndjson` y la rotación numérica `rabbit@host.log.N` descomprimida.

El formato reconoce `time`, `level`, `msg` y el PID Erlang `pid`, con evidencia del broker en el dominio, módulo o archivo fuente al detectar la muestra. Si la muestra identifica RabbitMQ, admite también registros del mismo formateador de bibliotecas Erlang/OTP, aunque no declaren dominio RabbitMQ. Los archivos genéricos sin evidencia del broker y las mezclas reconocibles con otro formato no se etiquetan como RabbitMQ. Si se personalizan o eliminan los campos mediante `field_map`, no se garantiza compatibilidad.

- Los niveles explícitos DEBUG, INFO, NOTICE, WARNING, ERROR, CRITICAL, ALERT y EMERGENCY se conservan (normalizados a mayúscula para los recuentos). Los avisos no se cuentan como errores ni se adivina severidad a partir del mensaje.
- Fecha RFC3339 con espacio o T, zona explícita y hasta seis decimales; la fecha original conserva precisión de microsegundos. Los gráficos UTC usan milisegundos. Para evitar ambigüedad, no se aceptan fechas sin zona ni los formatos de época numérica configurables.
- Los dominios, PID Erlang, módulo/función/aridad, archivo y línea de código se muestran cuando existen. La línea del archivo importado es independiente de la línea de código Erlang.
- Los errores de conexión y canal se cuentan solo con los dominios literales `rabbitmq.connection` y `rabbitmq.channel`. No equivalen a recuentos de conexiones activas o de canales abiertos. Los mensajes de colas se consultan por su dominio registrado.
- Se procesan todos los registros válidos, con vista previa de 25 entradas, hasta 500 grupos de dominio y de proceso y 10 errores recientes. El dashboard advierte si no se agruparon todos los registros; el editor conserva acceso exacto a los archivos completos, incluido el contenido JSON original.
- Los filtros exactos y los informes Markdown se ejecutan localmente. Revisa los datos privados del registro antes de compartir el informe.

No admite texto nativo sin JSON, eventos de `rabbitmq-diagnostics consume_event_stream`, archivos de otros servicios, syslog encapsulado ni mapeos JSON personalizados. El ensayo automatizado usa únicamente datos sintéticos, incluyendo offsets y campos nativos, y 50.000 registros.
