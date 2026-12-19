# Importar Traefik Access Log (JSON)

Este formato corresponde a las peticiones HTTP registradas por Traefik, no a los logs de su proceso ni a los eventos de Kubernetes. Usa la configuración estática oficial de Traefik:

```yaml
accessLog:
  format: json
  filePath: /var/log/traefik/access.log
```

Puedes empezar con el [archivo de ejemplo sintético](examples/traefik-access.ndjson).

Importa una copia local en UTF-8 como `.log`, `.txt`, `.jsonl` o `.ndjson`: un objeto JSON por línea, sin prefijos de Compose ni envoltorios del runtime del contenedor. No se admiten arrays, JSON indentado, CLF ni archivos comprimidos. Conserva `StartUTC` o `StartLocal` con zona, `RequestMethod`, `RequestPath`, `DownstreamStatus` y al menos uno de `Duration`, `OriginStatus`, `RouterName`, `ServiceName` o `entryPointName` como evidencia adicional del formato.

- **HTTP al cliente** (`DownstreamStatus`) es la respuesta final. **Resultado del proxy** (`OriginStatus`) puede ser un estado del backend o uno calculado por Traefik si el backend no respondió correctamente. Un 5xx ahí no demuestra que lo enviara la aplicación. Un `0` explícito indica que Traefik no pasó la petición al backend; un campo ausente o inválido aparece como **Sin dato**.
- **Latencia p95 por servicio** usa `Duration` (tiempo total convertido de ns a ms) y muestra el límite superior aproximado del percentil mediante un histograma. Cada resultado muestra cuántas duraciones válidas se usaron. Los registros sin servicio o duración no cuentan en ese ranking.
- **Rutas con 5xx** agrupa por método y los primeros 2048 caracteres de la ruta sin la consulta. Cada fila enlaza al primer fallo de esa ruta en el archivo original. El editor permite filtrar el archivo entero por router, servicio y familia HTTP del cliente o del proxy.
- Los totales se calculan sobre todo el archivo por bloques. Cada ranking retiene como máximo los primeros 256 grupos distintos y muestra hasta 12; si ese límite excluye filas, el dashboard lo indica.
- El análisis es local. Antes de compartir un archivo o una captura del editor, revisa IP, cabeceras, rutas y parámetros: el archivo original no se modifica ni se anonimiza.

[Documentación oficial de registros de acceso de Traefik](https://doc.traefik.io/traefik/observability/access-logs/).
