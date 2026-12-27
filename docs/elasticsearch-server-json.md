# Elasticsearch Server JSON

Importa el archivo nativo `<cluster>_server.json` de Elasticsearch (ECSJsonLayout) como texto UTF-8. También se aceptan `.log`, `.txt`, `.jsonl` y `.ndjson`. Primero descomprime las rotaciones `.gz` o `.zip`; no se admite una exportación con un array envolvente ni la salida de Compose con prefijos.

## Contrato y alcance

- Un objeto JSON completo por línea física, con campos ECS planos (claves con puntos), `event.dataset: elasticsearch.server`, `ecs.version`, `@timestamp` zonificado, `log.level`, `log.logger` y `message`. Se excluyen otros datasets (slow logs, deprecation, audit, aplicaciones ECS arbitrarias), formatos de texto y JSON reestructurado por agentes externos.
- El modo NDJSON conserva la traza de excepción como string con saltos codificados o array de strings en el mismo objeto. Las variantes antiguas cuyo JSON de excepción ocupa varias líneas físicas no están soportadas; deben exportarse como JSON de una línea por evento antes de importar.
- Niveles Log4j explícitos: ERROR/FATAL cuentan como errores, WARN como aviso, INFO/DEBUG/TRACE como otros. Nunca se deducen niveles de mensajes o excepciones. El campo `error.type` es independiente de la severidad.
- Se conserva la fecha original y se normaliza a UTC con precisión de milisegundos para las gráficas. Fechas sin zona o inválidas se rechazan.
- Clúster/nodo/logger/excepción agrupan por valor literal presente; UUID de clúster e ID de nodo son opcionales y se consultan en el inspector si figuran. Los nombres repetidos en clústeres distintos no representan identidades globales.
- Totales de todo el archivo, vista previa hasta 25 registros, hasta 500 grupos por dimensión (12 visibles, con contador de omisiones), hasta 10 errores recientes por fecha UTC. Límite de línea: 1 Mi caracteres. El editor permite filtrar valores exactos y consultar el original fuera de la vista previa.
- El informe Markdown usa la capa común. No se conectan nodos ni se suben archivos. Antes de compartir informes, comprueba los datos contenidos en los mensajes o trazas.

Fuentes: [Configuración Log4j y JSON de Elasticsearch](https://www.elastic.co/docs/deploy-manage/monitor/logging-configuration/elasticsearch-log4j-configuration-self-managed), [campos ECS de error](https://www.elastic.co/docs/reference/ecs/ecs-error), [campos ECS de log](https://www.elastic.co/docs/reference/ecs/ecs-log). Las muestras de tests son sintéticas y no contienen identificadores o datos reales.

## Validación

`npm run test:run -- --maxWorkers=1 elasticsearchServer ElasticsearchDashboard` valida contrato, agregados, navegación, dashboard, informe, workers reales y volumen de 50.000 eventos.
