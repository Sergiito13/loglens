# Kubernetes CRI Logs

Importa una copia textual autorizada de la salida nativa de un contenedor CRI (por ejemplo `0.log`), no el JSON de Kubernetes Events ni la salida de `kubectl logs` sin cabeceras nativas. No se conecta a un clúster ni solicita credenciales. Se importa un archivo por vez, sin mezclar contenedores ni rotaciones.

Prueba primero la [muestra sintética](samples/kubernetes-cri.example.log).

Formato: fecha RFC3339Nano, flujo `stdout` o `stderr`, etiqueta `P` (parcial) o `F` (final), y contenido. Se conserva la fecha original y los nanosegundos; la actividad utiliza milisegundos UTC. Los espacios del contenido se conservan. Se valida el calendario, hora y desplazamiento UTC.

El parser y el editor mantienen cada línea física original. El resumen agrupa una secuencia observada P…F del mismo flujo en el mismo archivo, incluso si hay registros válidos del otro flujo intercalados, concatenando los fragmentos sin introducir saltos. Una línea inválida/vacía o un descenso temporal del mismo flujo interrumpe la continuidad; las P pendientes se guardan como secuencias incompletas, también al terminar el archivo. Una F aislada queda como mensaje finalizado observado, sin afirmar que el archivo contiene el comienzo original (puede ser una rotación). No se unen fragmentos de archivos separados. Se almacenan solo dos secuencias pendientes simultáneas y una vista previa de 512 caracteres por grupo; los contadores físicos y de fragmentos siguen exactos.

stdout/stderr identifican origen y no severidad. La actividad UTC y los recuentos por flujo representan mensajes finalizados observados, no líneas físicas; las secuencias incompletas se muestran aparte. Las diez últimas agrupaciones incluyen primera/última línea física (pueden contener intercalaciones), número de fragmentos y estado. El editor abre la primera línea original, permite filtros exactos por flujo y etiqueta P/F y búsqueda física del texto; no busca concatenaciones que atraviesan registros.

Límite de línea física: 1 MiB. No se procesan archivos comprimidos, etiquetas diferentes de P/F, ni múltiples rotaciones en una misma importación. Los datos pueden ser sensibles, trabaja siempre sobre copias autorizadas.

Referencia: [propuesta oficial de logging CRI de Kubernetes, archivo histórico](https://github.com/kubernetes/design-proposals-archive/blob/main/node/kubelet-cri-logging.md). Implementación independiente; muestras originales y sintéticas, sin datos reales.
