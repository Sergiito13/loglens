# Spring Boot / Logback (registro de texto)

La [demostración sintética](examples/spring-boot-dashboard-demo.log) se genera con
`node scripts/generate-spring-boot-dashboard-demo.mjs` e importa como archivo de texto.

- La unidad de conteo es el evento de cabecera: una traza Java reconocida no añade
  nuevos eventos. Los niveles TRACE, DEBUG, INFO, WARN y ERROR son los nativos.
- Los dos relojes (UTC y hora del registro sin zona) se mantienen separados; las
  barras abren eventos ERROR/WARN del intervalo exacto semiabierto.
- Los rankings de logger y clase de excepción se limitan a ERROR y solo agrupan
  las clases realmente reconocidas en la traza, no causas inferidas. Los hilos
  se cuentan por etiqueta exacta en ERROR/WARN, sin deducir saturación.
- Se siguen hasta 512 hilos, se muestran los 10 primeros y se indican los eventos
  omitidos. Las últimas ocho incidencias siguen el orden físico del archivo y
  abren la cabecera original.
- El análisis sigue siendo local; los mensajes y nombres pueden contener datos
  privados. Revisa las capturas antes de compartirlas. El informe común no cambia.
