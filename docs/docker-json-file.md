# Docker JSON File

El driver `json-file` nativo de Docker conserva objetos JSON con `log` (texto), `stream` (stdout/stderr) y `time` (fecha UTC RFC3339Nano). Este formato es distinto del texto de Docker Compose. Según la [documentación oficial de Docker](https://docs.docker.com/engine/logging/drivers/json-file/), los archivos del daemon no se deben manipular externamente; importa únicamente una copia local autorizada preparada fuera de la operación del daemon. No se conecta a Docker ni solicita credenciales.

Admite una copia sin compresión `*-json.log`, `*-json.log.1` y otras rotaciones numeradas, o `.log`, `.txt`, `.json`, `.jsonl`, `.ndjson` con un objeto por línea; no archivos gzip, JSON arrays, drivers locales binarios ni importación simultánea/ordenación automática de varias rotaciones. Para los nombres rotados sin extensión convencional, usa arrastrar y soltar. Una importación corresponde a un archivo, no a toda la historia del contenedor. Docker puede usar `max-size` y `max-file` para rotar los registros, y opcionalmente comprimirlos.

Prueba primero la [muestra sintética](samples/docker-json.example.log).

El importador valida la fecha real, conserva los nanosegundos originales y usa milisegundos para la gráfica UTC. Los saltos internos del mensaje JSON se mantienen en el inspector; un registro sin LF final puede ser un fragmento, pero no se une por conjeturas. El número de línea física corresponde al objeto original, no a las líneas decodificadas. El límite de lectura por línea física es 1 MiB. Los atributos adicionales no se agregan en el dashboard, pueden contener datos sensibles: examínalos solo localmente.

stdout y stderr son flujos, no severidades: stderr no se cuenta como error. El resumen cuenta cada objeto válido una vez y muestra registros sin salto final, multilínea, flujos y los últimos diez registros en orden físico. La gráfica solo representa los flujos. El editor permite filtros exactos por flujo y forma del mensaje, búsqueda en texto decodificado y fecha, y apertura de línea original.

Las muestras y fixtures son sintéticas y originales, sin registros reales ni credenciales. Referencia del formato: Docker Docs, implementación independiente.
