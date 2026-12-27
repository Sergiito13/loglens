# Importar Caddy Access Log (JSON)

LogLens lee el log de acceso HTTP nativo de Caddy: un objeto JSON por línea. No lee logs internos de Caddy, arrays JSON, JSON indentado ni archivos comprimidos. Usa una extensión .log, .txt, .jsonl o .ndjson.

Activa el log de acceso en el sitio de Caddy y selecciona el formato JSON, por ejemplo:

```caddyfile
example.com {
    log {
        output file /var/log/caddy/access.log
        format json
    }
    respond "OK"
}
```

- [Directiva log de Caddy](https://caddyserver.com/docs/caddyfile/directives/log)
- [Estructura de los registros JSON](https://caddyserver.com/docs/logging)
- [Archivo sintético de ejemplo](examples/caddy-access.ndjson)

El dashboard muestra peticiones, 4xx, 5xx, p95 aproximado de las duraciones informadas, actividad en UTC y las rutas más lentas por dominio y método. El p95 se estima con un histograma acotado: muestra el límite superior del intervalo, sin superar el máximo observado. La clasificación de rutas retiene hasta 256 combinaciones; las omitidas se indican y no alteran las métricas globales. La serie HTTP excluye las líneas NOP (estado 0), que se cuentan aparte en el total de peticiones.

Pulsa **Abrir en el editor** para ver el archivo o aplicar filtros por familia HTTP y dominio. El pico 5xx y el ranking enlazan a líneas originales, incluso más allá de la vista previa. El resumen no incluye cabeceras ni parámetros de URL; el editor conserva el texto original localmente. No compartas archivos que contengan credenciales u otros datos privados.

## Demo del dashboard

[Importar el archivo de demostración](examples/caddy-dashboard-demo.ndjson) (960 peticiones sintéticas, cuatro dominios, dos incidentes de 5xx y latencia elevada). Regenerar con node scripts/generate-caddy-dashboard-demo.mjs. No contiene datos reales.

La distribución de latencia utiliza intervalos exactos; el p95 sigue siendo una estimación del histograma. El ranking de dominios se ordena por 5xx, 4xx y volumen, con límite de 128 dominios (hasta 12 visibles). Los agregados globales no pierden registros al alcanzar los límites. Cada tarjeta, intervalo, dominio y ruta enlaza al editor; los filtros de ruta combinan dominio, método y ruta normalizada, sin parámetros. Si no existen duraciones o errores, los controles correspondientes permanecen desactivados.