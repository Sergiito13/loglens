# MongoDB / JSON log

Importa una copia UTF-8 del archivo de diagnóstico de `mongod` o `mongos` con registro estructurado nativo (MongoDB 4.4 y posteriores). El formato requiere un objeto JSON completo por línea, con `t.$date` ISO 8601 con zona, `s`, `c`, `id`, `ctx` y `msg`. `attr` es opcional, igual que los metadatos de servicio y truncamiento del servidor. Consulta la [referencia oficial de mensajes](https://www.mongodb.com/docs/manual/reference/log-messages/).

1. Usa una copia del registro, preferiblemente una rotación ya cerrada. Extensiones admitidas para este formato: `.log`, `.txt`, `.json`, `.jsonl`, `.ndjson` o nombre `mongod.log.<fecha>` de rotación nativa; descomprime antes si corresponde. No se admiten arrays JSON, salida indentada, logs de versiones de texto antiguas, perfiles de `system.profile`, auditorías u otros objetos JSON genéricos.
2. Arrastra el archivo. LogLens detecta por contenido en las primeras 50 líneas no vacías hasta 64 KiB. No se mezcla con Compose, Docker JSON, Nextcloud, ni otras fuentes. Los registros inválidos posteriores se cuentan aparte. Cada línea física no vacía válida representa un evento; las fechas se normalizan a UTC y el visor conserva el dato original.
3. Explora niveles, componentes, contextos, últimas incidencias y consultas lentas **observadas**. Los errores son solo severidades `E` y `F`; `W` es aviso, `I` informativo y `D`/`D1`–`D5` depuración (el código original queda en el inspector). El motor nunca infiere errores por palabras del mensaje.
4. Un mensaje `Slow query` identifica una consulta marcada por el registro; otras duraciones no se cuentan. Duración, p95 estimado y máxima solo usan las consultas que incluyen `attr.durationMillis` numérico y no negativo. El umbral, filtro y muestreo dependen de la configuración MongoDB; estas cifras no describen todas las operaciones ni rendimiento global. El detalle conserva namespace, plan, métricas examinadas, contexto y línea original cuando están disponibles.
5. Pulsa una agrupación o resultado para abrir el editor. Los filtros de nivel, componente, contexto, namespace, ID y consultas lentas evalúan los campos exactos. El pico selecciona solo `ERROR`/`FATAL` dentro de su rango UTC. El informe común Markdown reutiliza las estadísticas completas, no las 25 entradas de vista previa.

## Límites y privacidad

La lectura incremental limita cada línea a 1 MiB; el proceso no carga el archivo completo en una única cadena. El resumen conserva hasta 25 entradas de vista previa, diez errores y diez consultas más lentas, histograma de latencia acotado y hasta 500 componentes/contextos; el desglose parcial no afecta los totales. No se interpretan ni ejecutan instrucciones del campo `command`; el JSON original permanece disponible en el editor. Los logs pueden contener nombres, operaciones y datos sensibles: el procesamiento y el informe son locales, pero revisa los datos antes de compartirlos fuera del navegador.

## Ejemplo y validación

`docs/samples/mongodb-json.example.log` contiene exclusivamente ejemplos sintéticos. Las pruebas cubren BOM/CRLF, troceado, fechas/offsets inválidos, detección cruzada, código de depuración, consultas observadas, filtros, línea física, importación real vía worker, dashboard e informe. Se incluyen 50.000 registros sintéticos con contextos únicos para probar cardinalidad y vista previa acotada.
