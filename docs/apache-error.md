# Apache HTTP Server 2.4 Error Log

Importa el archivo de texto configurado en la directiva `ErrorLog`, normalmente
`error.log` o `error_log`. Puedes arrastrar `error_log` sin extensión. Si el
selector de archivos lo oculta, cambia a «Todos los archivos» o arrástralo.
También puedes importar una copia con extensión `.log` o `.txt`.

La detección se basa en el contenido, no en el nombre. Este formato registra
diagnósticos del servidor, no peticiones HTTP como Common y Combined. Se admite
el formato de archivo estándar de Apache 2.4, con fecha, módulo, nivel y PID;
hilo, cliente o extremo remoto, estado del sistema y código `AHxxxxx` se muestran cuando están presentes. Un evento
válido no necesita tener código AH. Las líneas de arranque temprano sin módulo, nivel y PID quedan fuera. No se admiten formatos personalizados
`ErrorLogFormat`, salida syslog ni archivos comprimidos. Las líneas que no
coinciden con el formato no se suman como eventos. Consulta la
[documentación de Apache](https://httpd.apache.org/docs/2.4/logs.html#errorlog).

- **Importación:** se procesa por bloques en el navegador; se guardan como
  vista previa hasta 25 registros, no el archivo completo en memoria.
- **Editor:** busca en todo el archivo, filtra nivel, módulo o código y
  abre el contexto de la línea original. La hora se conserva sin atribuirle
  una zona horaria que el servidor no haya escrito.
- **Dashboard:** cuenta como errores los niveles `emerg`, `alert`, `crit`
  y `error`. Las listas utilizan esos niveles, conservan hasta los primeros
  1.000 grupos distintos y avisan si el desglose es parcial. Los totales no
  se recortan. Los últimos errores siguen el orden físico del archivo.

## Verificación con archivos sintéticos

Usa un directorio nuevo fuera del repositorio. El generador escribe archivos
de 200, 15.000 y 1.000.000 eventos (LF o CRLF), con caracteres UTF-8,
líneas dañadas y un marcador al final. No usa datos reales de clientes.

```powershell
$fixtures = Join-Path $env:TEMP ('loglens-apache-' + [guid]::NewGuid().ToString('N'))
node scripts/generate-apache-error-fixtures.mjs $fixtures
$env:LOGLENS_APACHE_FIXTURES = $fixtures
npm run test:run -- scripts/apache-error-fixtures.test.mjs
```
