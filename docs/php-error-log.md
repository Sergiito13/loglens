# PHP Error Log

LogLens admite el archivo **de texto plano de diagnósticos nativos de PHP**. No requiere conectar a un servidor, ejecutar PHP, leer código fuente ni cambiar la configuración de producción. Utiliza una copia del registro existente y exáminala localmente.

Referencias oficiales:
- [PHP: errores de diagnóstico](https://www.php.net/manual/en/language.error-handling.diagnostic.php).
- [PHP: configuración del registro de errores](https://www.php.net/manual/en/errorfunc.configuration.php).

## Formato y límites

- Los encabezados llevan fecha `[dd-Mon-YYYY HH:mm:ss zona]` y etiqueta nativa `PHP Fatal error:`, `PHP Parse error:`, `PHP Recoverable fatal error:`, `PHP Catchable fatal error:`, `PHP Warning:`, `PHP Notice:`, `PHP Deprecated:` o `PHP Strict Standards:`.
- UTC/GMT y offsets numéricos explícitos se normalizan a UTC. Otras zonas (incluidos nombres IANA y abreviaturas) se conservan como hora del registro y zona textual, sin inventar el desfase ni asumir la zona local. La gráfica UTC excluye estos eventos. El informe común advierte si las fechas carecen de zona resoluble.
- El archivo y la línea de código se extraen solo cuando constan en el mensaje nativo. Una traza fatal se asocia a su diagnóstico únicamente si contiene `Stack trace:` seguido de marcos `#n` y/o la línea nativa `thrown in … on line n`. Las continuaciones con encabezado requieren fecha y zona coincidentes.
- Cada traza cuenta como un evento; se conservan números de línea físicos. Un diagnóstico nuevo, línea vacía, línea no reconocida o EOF cierra el evento. Las variantes personalizadas, Xdebug y mensajes arbitrarios de `error_log()` sin etiqueta de diagnóstico se excluyen. No es el registro de errores del daemon PHP-FPM, el slowlog, la salida de Apache ni los logs de Laravel.
- Los niveles se mantienen en el inglés nativo. Fatal/Parse/Recoverable/Catchable constituyen el grupo de errores; Warning, Notice, Deprecated y Strict Standards no se reclasifican por el texto.
- Importación mediante `.log`, `.txt`, `error_log`, `php_error_log` o las variantes de nombre PHP específicas declaradas por el selector; no archivos `.php`. El analizador usa contenido, nunca nombre como prueba del formato.
- Vista previa limitada a 25 eventos; trazas a 32 KiB, ranking de hasta 500 grupos de 512 caracteres, 12 visibles. Los totales se calculan sobre el archivo completo. Se puede abrir el archivo original, buscar dentro de la traza y filtrar por nivel, archivo o clase exactos. El informe Markdown utiliza el contrato común.
- No se interpretan ni ejecutan los datos. El registro podría contener datos personales o secretos; revisa cualquier informe antes de compartirlo.

Ejemplo ficticio:

```text
[27-Dec-2026 10:11:12 UTC] PHP Warning: Example warning in /srv/demo/index.php on line 12
[27-Dec-2026 10:12:13 +0100] PHP Fatal error: Uncaught TypeError: Example error in /srv/demo/app.php:45
Stack trace:
#0 /srv/demo/index.php(12): run()
#1 {main}
  thrown in /srv/demo/app.php on line 45
```

La prueba de volumen genera **50.000 eventos sintéticos** en memoria, incluido un fatal multilínea al final del archivo fuera de la vista previa, y verifica los recuentos, el editor y la numeración física. No contiene archivos reales de usuarios.

## Dashboard de diagnóstico

La [demo sintética](examples/php-error-dashboard-demo.log) se genera con
`node scripts/generate-php-error-dashboard-demo.mjs`. Las tarjetas y los grupos
abren filtros exactos. Los puntos de código agrupan el par archivo/línea
explícitos (distinto del número de línea físico del registro). Los diagnósticos
repetidos agrupan el par nivel/mensaje exacto, sin adivinar causas similares.
Se siguen hasta 500 claves, se muestran ocho por desglose y las omisiones
se indican. El mensaje para agrupación tiene un límite de 1.024 caracteres y
la clave serializada de 4.096; no se agrupan mensajes truncados. Se puede abrir
cada traza, fecha sin zona resuelta y registro sin ubicación explícita. Los
errores recientes incluyen el rango físico de la traza reconocida. No se
accede al archivo PHP citado. El informe común y la privacidad local se conservan.