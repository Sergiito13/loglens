# Importar PHP-FPM Slow Log

El archivo nativo de peticiones lentas registra **dónde estaba PHP al superar el umbral**, no la duración total ni necesariamente un fallo de la petición. Cada cabecera con pool/PID, script de entrada y pila (o aviso de volcado fallido) forma **un evento**, aun cuando tenga varias líneas.

## Archivo compatible

- Usa una copia en texto UTF-8 del archivo indicado en la opción `slowlog` del pool. Los sufijos `.slow`, `.slowlog`, `.log` y `.txt` son compatibles. No se admiten archivos comprimidos, mezclas de formatos ni prefijos de Docker Compose o syslog.
- Si no se genera en tu entorno, consulta `request_slowlog_timeout` en la [configuración oficial de PHP-FPM](https://www.php.net/manual/es/install.fpm.configuration.php#request-slowlog-timeout). Su valor por defecto es 0 (desactivado). LogLens no necesita acceso a PHP-FPM, a los contenedores ni al servidor.
- La [implementación del volcado](https://github.com/php/php-src/blob/PHP-8.5/sapi/fpm/fpm/fpm_php_trace.c) imprime la pila y puede señalar un fallo o una traza parcial. Los números de línea del editor siempre son los del **archivo de log**, no los de los scripts.
- La fecha nativa se trata como hora local tal como viene en el log, **sin inferir zona horaria**. Para archivos muy largos en el tiempo, el gráfico agrupa intervalos de más de una hora para mantener un máximo de 120 barras. No se deduce latencia, percentiles ni códigos HTTP.
- Los desgloses contienen recuentos por pool, script de entrada y función/archivo del primer marco; no son perfiles de tiempo en funciones ni pruebas de que una función sea la causa raíz. Los agrupadores están acotados y avisan si omiten valores. Las trazas largas se recortan en el inspector; el archivo original no se modifica.
- Los registros pueden incluir nombres de proyectos y rutas internas. El análisis se ejecuta en el navegador; revisa esos datos si decides compartir manualmente un archivo.

Arrastra el archivo, abre un grupo o una de las últimas trazas y busca por el mensaje de la pila. El editor devuelve la cabecera de cada traza que coincide, deja ver sus líneas originales en el inspector y permite volver al archivo completo.

## Pruebas sintéticas

Desde la raíz del proyecto (ejemplo en PowerShell):

```powershell
node scripts/generate-php-fpm-slow-fixtures.mjs ../php-fpm-synthetic
$env:LOGLENS_PHP_FPM_FIXTURES = (Resolve-Path ../php-fpm-synthetic).Path
npm run test:run -- scripts/php-fpm-slow-fixtures.test.mjs
Remove-Item Env:LOGLENS_PHP_FPM_FIXTURES
```

El directorio debe ser nuevo y queda fuera de Git. Se generan 200, 15.000 y 1.000.000 trazas sintéticas. Incluyen BOM, CRLF, caracteres UTF-8, volcados fallidos, líneas dañadas y una última línea sin salto. Busca `LOGLENS_FPM_EOF_PROBE` para saltar a la última traza.
