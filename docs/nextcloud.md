# Importar nextcloud.log

1. Si el servidor usa el registro nativo a archivo, copia `nextcloud.log`
   desde el directorio de datos o desde la ruta indicada por `logfile`. Usa
   una copia coherente del archivo; descomprime el rotado antes de abrirlo.
2. En LogLens importa texto UTF‑8 como `.log`, `.txt`, `.jsonl` o
   `.ndjson`: un objeto JSON por línea. Prueba con la
   [muestra sintética](samples/nextcloud.example.ndjson).
3. Revisa los errores por app y clase. Pulsa una excepción para abrir el
   editor filtrado, o un pico en la gráfica para ver sus ERROR y FATAL.
   En el inspector, **Ver esta petición** sustituye los filtros por el
   `reqId` exacto, para mostrar también los eventos informativos relacionados.

## Qué se cuenta

- Los niveles nativos 0–4 se muestran como DEBUG, INFO, WARNING, ERROR y
  FATAL. Una línea válida es un evento, no necesariamente una petición.
  La tarjeta de apps afectadas solo cuenta apps con al menos un aviso o error.
- Solo fechas ISO con zona explícita y válida entran en la gráfica UTC.
  Un formato de fecha personalizado sigue siendo visible en el registro
  original, pero no se adivina su zona horaria.
- El ranking muestra hasta 12 grupos de excepciones. En archivos con
  cardinalidad extrema se limita el seguimiento a 500 grupos y 500 apps;
  los eventos fuera del desglose siguen sumando en los totales.
- No se interpretan el registro de auditoría `audit.log`, exportaciones
  syslog, arrays JSON ni logs del cliente de escritorio. Los registros
  `admin_audit` se descartan incluso dentro de un archivo válido.

El archivo no sale del navegador. La vista resumida no muestra usuarios,
IPs ni argumentos de la traza; el archivo original puede contenerlos.
No compartas registros o capturas sin revisar datos sensibles.

[Manual oficial de registro de Nextcloud](https://docs.nextcloud.com/server/stable/admin_manual/configuration_server/logging_configuration.html)

## Dashboard de diagnóstico

La [demostración sintética](examples/nextcloud-dashboard-demo.log) se genera con
`node scripts/generate-nextcloud-dashboard-demo.mjs`. Los niveles y las apps
abren filtros exactos; las peticiones muestran hasta 12 IDs con incidencias
y sus eventos informativos relacionados, sin deducir causa, duración ni estado.
Solo se conservan hasta 500 apps y 500 IDs para el desglose de volumen;
los registros omitidos cuentan en los totales y se indican en la pantalla.
Los seis últimos errores con fecha UTC válida enlazan a la línea física.
El resumen no muestra mensajes, usuarios, IPs, rutas ni argumentos de trazas;
los IDs de petición son datos del archivo y deben revisarse antes de compartir
capturas. El informe común y el análisis local permanecen intactos.