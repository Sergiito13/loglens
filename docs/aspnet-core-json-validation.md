# Validación de ASP.NET Core JSON Console

LogLens admite la salida nativa de `AddJsonConsole()`: un objeto JSON por línea. Para un log exportado, usa `.log`, `.txt`, `.jsonl` o `.ndjson`. No es un importador de JSON genérico, Serilog/CLEF, JSON indentado en varias líneas ni salida con prefijos añadidos. Las excepciones con saltos de línea escapados siguen siendo un único evento.

La [muestra nativa](../src/core/logs/parsers/fixtures/aspnet-core-native.md) proviene del formateador de Microsoft. El generador de volumen no ejecuta ASP.NET ni copia tráfico real: reproduce su envoltorio JSON con datos sintéticos.

## Reproducir en PowerShell

Desde la raíz del proyecto, con Node.js y las dependencias instaladas:

```powershell
$fixtureDir = Join-Path $env:TEMP ('loglens-aspnet-' + [guid]::NewGuid().ToString('N'))
node scripts/generate-aspnet-core-fixtures.mjs "$fixtureDir"
$env:LOGLENS_ASPNET_CORE_FIXTURES = $fixtureDir
npm run test:run -- scripts/aspnet-core-fixtures.test.mjs
Remove-Item Env:LOGLENS_ASPNET_CORE_FIXTURES
```

El directorio debe ser nuevo para evitar sobrescribir logs existentes. Reserva al menos 500 MB de espacio. Los logs generados quedan fuera de Git.

| Archivo | Eventos válidos | Codificación y saltos |
| --- | ---: | --- |
| `aspnet-core-corto.log` | 200 | UTF-8 / LF |
| `aspnet-core-intermedio.jsonl` | 15.000 | UTF-8 con BOM / CRLF |
| `aspnet-core-carga.ndjson` | 1.000.000 | UTF-8 con BOM / CRLF |

Todos incluyen una línea vacía, una línea JSON inválida y un evento `Critical` al final sin salto posterior. El manifiesto registra los tamaños, recuentos y desplazamiento en bytes de ese evento. La prueba comprueba los recuentos completos del dashboard, su vista previa limitada a 25 registros, los datos de la gráfica con zona explícita y la línea original del último error con filtros simultáneos de nivel, categoría, ID y excepción.

Para una comprobación manual, importa el archivo grande, abre el último error del dashboard y comprueba que el editor muestra `LOGLENS_ASPNET_CORE_EOF_PROBE` en la línea **1.000.002**, con `EventId -19`. El tiempo de ejecución depende del equipo.


## Resultado de referencia

En Windows, los dos casos de volumen pasaron con un archivo máximo de
279.867.070 bytes. El dashboard contabilizó 11.237 errores (incluido un
`Critical`) y 24.116 avisos. De esos eventos, 4.639 no tenían una fecha
comparable y quedaron fuera de la gráfica. El editor localizó el registro
`Critical` de la línea 1.000.002 combinando búsqueda y filtros.

Esta validación ejercita los workers y el procesamiento/filtrado. No mide la
duración de una sesión interactiva en el navegador.

## Dashboard de diagnóstico

La [demo sintética](examples/aspnet-core-dashboard-demo.log) se genera con
`node scripts/generate-aspnet-core-dashboard-demo.mjs`. Los niveles y los pares
exactos categoría/EventId abren el editor con sus filtros. Se agrupan únicamente
tipos de excepción .NET cualificados explícitos al inicio de Exception. Los
RequestId se leen solo de las propiedades estructuradas State/Scopes (hasta 64
scopes), deben ser inequívocos y de hasta 256 caracteres de identificador.
No se infiere RequestId desde texto, ruta ni TraceId. Los rankings siguen hasta
512 claves y muestran hasta 10; los registros que quedan fuera siguen en los
totales. Las barras UTC abren intervalos semiabiertos; sin zona no se adivina
la fecha. Los últimos errores son por orden físico del archivo. Todos los datos
se procesan localmente y las capturas pueden mostrar mensajes e identificadores
del archivo original; revísalas antes de compartirlas.