# Exportar tablas del informe (CSV)

En el menú **Opciones de informe**, elige **Exportar tablas CSV** o **Exportar CSV anonimizado**, y selecciona una tabla. No se vuelve a leer el archivo de origen: se usan las estadísticas agregadas del informe común, independientes del tramo de editor.

- **Niveles y estados**: recuentos completos del análisis, no eventos individuales.
- **Error principal**: únicamente el grupo exacto más frecuente; se omite si el ranking no está disponible por límites de memoria o longitud.
- **Picos de errores**: hasta cinco intervalos por frecuencia, con su ancho, los errores sin fecha excluidos y advertencia de zona cuando corresponde.
- **Métricas del formato**: solo los datos disponibles del informe, con sus indicadores de parcialidad cuando existen; no son todos los rankings del dashboard.

No hay tablas inventadas para análisis vacíos. Cada CSV contiene una sola sección y su alcance en las filas. Los registros crudos y el contexto literal quedan fuera. El nombre es genérico e independiente del archivo original.

CSV UTF-8 con BOM, coma, CRLF y comillas dobles (comillas internas duplicadas). El contenido de un campo que pueda ser interpretado como fórmula, incluidos prefijos de espacio/control, se protege con apóstrofo. También se protegen enteros de texto de 16 o más dígitos y ceros iniciales, conservando todos los dígitos (incluido uint64). En una hoja de cálculo importa como texto las columnas de identificadores, fechas y valores exactos; el apóstrofo puede aparecer en otros lectores. No se convierte el contador exacto a Number ni se promete anonimato absoluto.

La ruta anonimizada redacta las celdas antes de codificarlas en un Worker local, omite el nombre de origen de las celdas mediante las reglas existentes y no genera una vista previa original. Requiere revisión y confirmación de la salida completa. Los recuentos son sustituciones, no personas ni secretos únicos. Si el CSV supera el límite de 4 MiB de texto, se rechaza sin truncar ni descargar. Markdown, PDF y exportación original de los logs mantienen su comportamiento.
