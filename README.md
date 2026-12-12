# LogLens

Analiza archivos de registro en el navegador. Los archivos se procesan localmente con Web Workers; no se suben a un servidor.

## Formatos compatibles

- **Nginx Error**: el registro de errores de Nginx, habitualmente `error.log`.
- **HTTP Access Common / Combined**: registros de peticiones HTTP de servidores como Apache o Nginx cuando usan estos formatos estándar, habitualmente `access.log`. Common registra el cliente, la solicitud, el código HTTP y los bytes; Combined añade `Referer` y `User-Agent`. Las fechas del dashboard HTTP se muestran en UTC.
- **Laravel / Monolog**: logs de texto de Laravel (por ejemplo, `storage/logs/laravel.log`). Cada excepción multilínea cuenta como un evento. El dashboard muestra los niveles y las excepciones agrupadas por clase, ruta y línea, con acceso a los registros y a sus trazas en el editor.

Importa un archivo de texto plano `.log` o `.txt`. LogLens detecta el formato por el contenido, no por el nombre. Analiza hasta 64 KiB y las primeras 50 líneas no vacías para detectarlo y luego procesa el archivo completo. Common y Combined pueden coexistir. Importa los registros de formatos distintos por separado: una mezcla reconocible en la muestra se rechaza; las líneas no interpretables fuera de la muestra se cuentan aparte. Los formatos personalizados, JSON y archivos comprimidos no se admiten.

En HTTP Access puedes buscar y filtrar peticiones, pulsar el número de una fila para abrir su línea original o abrir el archivo completo en el editor. Estos formatos no incluyen por defecto la duración de las peticiones.

## Desarrollo

```sh
npm ci
npm run dev
npm run test:run
npm run lint
npm run build
npm run preview
```
