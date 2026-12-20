# IIS Access (W3C)

LogLens abre archivos `.log` y `.txt` de **IIS → Logging → Format: W3C**.
Prueba el [ejemplo sintético](examples/iis-w3c.log): contiene un 404.3, un 404.0
y un 503.0, todos sobre dominios/direcciones de documentación o rutas ficticias.

## Compatibilidad

- Conserva las directivas originales. Se necesita `#Fields` con `date`,
  `time`, `cs-method` y `cs-uri-stem`; el orden es libre y puede cambiar si
  aparece otro `#Fields`. La identificación usa `#Software` de IIS o las
  columnas distintivas `sc-substatus` y `sc-win32-status`. No es un importador
  universal de W3C, CSV de IIS, eventos de Windows ni HTTPERR.
- UTF‑8 (con o sin BOM), LF/CRLF/CR. Las fechas W3C se interpretan en UTC.
  Un bloque con una declaración inválida no hereda la anterior.
- `sc-status`, `sc-substatus`, `sc-win32-status`, `time-taken` y
  `sc-bytes` son opcionales. Un guion o un campo inválido no se convierte
  en cero. Los comentarios de cabecera no son peticiones.
- `time-taken` se usa tal como lo registra IIS, en ms. El p95 se estima con
  intervalos acotados y solo con las peticiones que traen duración. No equivale
  a tiempo interno de aplicación ni a una medición de red independiente.
- El gráfico lleva zoom temporal compartido con HTTP Access. El pico 5xx
  abre solo las peticiones 5xx de su intervalo. Los códigos de IIS abren sus
  coincidencias exactas y las rutas lentas llevan a su petición más lenta.
- Los rankings limitan su cardinalidad sin perder los totales globales.
  El inspector usa hasta 1.024 cambios de esquema; tras el límite, el editor
  conserva el texto y sus filtros siguen leyendo el archivo en orden.
- No se agregan consultas, IP, cookies, cabeceras ni nombres de usuario.
  Como en otros formatos, la vista de la línea original sí conserva el
  contenido del archivo. LogLens procesa en el navegador; no sube registros.

Referencias: [formato W3C y campos de Microsoft IIS](https://learn.microsoft.com/en-us/iis/manage/provisioning-and-managing-iis/configure-logging-in-iis)
y [códigos HTTP de IIS](https://learn.microsoft.com/en-us/troubleshoot/developer/webapps/iis/www-administration-management/http-status-code).
