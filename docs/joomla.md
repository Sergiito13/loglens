# Joomla: registro FormattedtextLogger

Importa el archivo de registro nativo desde una copia autorizada local. Se admite `.php` (por ejemplo `error.php`), `.log` y `.txt`; el archivo se interpreta exclusivamente como texto, nunca se ejecuta. No es necesario alterar la instalación Joomla ni su configuración.

Puedes probar la [muestra sintética](samples/joomla.example.log) sin acceder a una instalación.

## Dashboard de diagnóstico

- Los cuatro indicadores abren los registros válidos, errores, avisos u otros niveles exactos. El gráfico UTC permite seleccionar un tramo de incidencias (intervalo inclusivo al inicio y exclusivo al final).
- Las categorías muestran volumen por prioridades y botones independientes para errores o avisos. Los mensajes de incidencia se agrupan únicamente por la tupla exacta (prioridad, categoría y mensaje original); no se aproximan ni se deduce su causa. Se retienen hasta 500 combinaciones de mensajes de 1024 caracteres, con una clave serializada de 4096 caracteres como máximo, se muestran las primeras 12 por frecuencia y se advierte de las omisiones. Los totales no dependen de este límite.
- Cada incidencia y error permite abrir su registro original; al mostrar una agrupación se aplica su filtro exacto también con mensajes tabulados. Las fechas de primera y última aparición de la agrupación se muestran en UTC.
- [Demostración sintética](examples/joomla-dashboard-demo.log), regenerable con `node scripts/generate-joomla-dashboard-demo.mjs`.

## Formato y límites

- La cabecera `#Software: Joomla!` y una declaración `#Fields:` válida son obligatorias. Se reconocen cambios de cabecera en el mismo archivo.
- Se admite el formato nativo tabulado con `datetime` RFC 3339, o `date` y `time` GMT, `priority`, `message`, y opcionalmente `category` y `clientip`. Las fechas se validan y se presentan en UTC; no se usa el reloj del navegador.
- El mensaje final admite tabuladores. Formatos personalizados con separadores distintos o mensajes en varias líneas no delimitados pueden ser ambiguos: las líneas sin esquema válido se conservan como incidencias, no como eventos o errores inventados.
- Los niveles ERROR, CRITICAL, ALERT y EMERGENCY se cuentan como errores; WARNING se cuenta como aviso. INFO, NOTICE y DEBUG no son errores, aunque el mensaje incluya esa palabra.
- El dashboard agrega el archivo completo, limita las categorías registradas a 500 (512 caracteres máx.), muestra las 12 principales y los 10 errores más recientes. Se indican los eventos omitidos por cardinalidad y las líneas sin interpretar.
- Los filtros del editor son exactos por categoría y prioridad; la búsqueda puede consultar el mensaje, fecha, prioridad, categoría e IP original. Las entradas conservan su número de línea física.
- Los textos pueden contener información personal o confidencial (incluidas IP). Examínalos localmente y no publiques registros reales.

## Fuente y licencias

Contrato contrastado con el código público de Joomla CMS, `libraries/src/Log/Logger/FormattedtextLogger.php`, `libraries/src/Log/Logger.php` y `libraries/src/Date/Date.php`, [repositorio oficial](https://github.com/joomla/joomla-cms), distribuido bajo GNU GPL v2 o posterior. El parser TypeScript es una implementación independiente del formato; no copia código PHP. Las muestras incluidas son sintéticas, con IP de documentación RFC 5737; no se han usado archivos de ninguna instalación privada.
