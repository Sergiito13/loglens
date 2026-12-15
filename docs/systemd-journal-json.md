# systemd Journal JSON · Fase 1

Exportar desde Linux:

```sh
journalctl -b -o json --no-pager > journal.jsonl
```

La detección usa campos de direccionamiento nativos, no el nombre de archivo ni un
objeto genérico con mensaje y nivel. El parser conserva el mensaje, prioridad,
servicio (unidad de sistema/de usuario o identificador syslog), host, arranque
y línea original. Expone la fecha en UTC con milisegundos y conserva los
microsegundos originales como texto. Si el nivel no consta, queda como desconocido.
Los campos de mensaje ausentes, nulos o binarios no se inventan; el JSON original
se conserva en parseo. Los valores textuales repetidos se muestran en líneas
separadas dentro del mismo evento.

Se aceptan .log, .txt, .jsonl y .ndjson en el flujo común. El editor especializado,
el dashboard y las pruebas de volumen quedan para fases posteriores. Fuera de
alcance: .journal binario, syslog de texto, json-pretty, json-seq y Journal Export Format.

Referencia: [Journal JSON Format](https://systemd.io/JOURNAL_EXPORT_FORMATS/).

## Fase 2: importación por bloques

El procesamiento reutiliza el worker y el lector de bloques existente. Cuenta
todo el archivo, conserva como máximo 25 eventos de vista previa y acota a
4 Ki caracteres los campos de texto de vistas previas largas. Las líneas
malformadas dentro del límite del lector se contabilizan sin perder los
eventos siguientes. Si una línea supera el límite del lector (1 Mi caracteres),
la importación se detiene de forma explícita. Los archivos no salen del navegador.

La pantalla al terminar muestra los totales; el editor con filtros y los
gráficos por servicio y arranque siguen fuera de esta fase.

## Fase 3: editor

Tras la importación, **Abrir en el editor** permite combinar prioridad,
servicio exacto, host e ID de arranque. El filtro **Errores** equivale a
las prioridades syslog 0–3. La búsqueda usa el mensaje decodificado y los
metadatos, y consulta el archivo completo, no solo la vista previa.
El inspector muestra la fecha UTC, los microsegundos originales, la unidad,
el host, el PID, la prioridad y el cursor cuando están disponibles.

## Fase 4: dashboard

El worker agrega todos los eventos válidos, aunque la vista previa solo
conserve 25. Distingue errores (prioridades 0–3), avisos (4), eventos sin
prioridad conocida y líneas inválidas. Los diez servicios y diez arranques
visibles se ordenan por errores, avisos y volumen. El desglose admite hasta
512 claves por dimensión; cuando las supera, indica el número de eventos
omitidos del desglose sin alterar los contadores globales ni el gráfico.

El gráfico agrupa errores y avisos en UTC y ofrece una tabla con los mismos
datos. Los grupos abren el editor con su filtro, y los seis errores más
recientes abren su línea original. La recencia se ordena por fecha, no por
la posición en archivos desordenados.

## Fase 5: pruebas de volumen reproducibles

Los archivos de prueba son **sintéticos**; no contienen logs de un servidor
real. El generador escribe por lotes y requiere un directorio nuevo. Reserva
al menos 550 MB de espacio y mantén los resultados fuera de Git.

| Archivo | Eventos válidos | Codificación y saltos |
| --- | ---: | --- |
| journal-corto.log | 200 | UTF-8 / LF |
| journal-intermedio.jsonl | 15.000 | UTF-8 con BOM / CRLF |
| journal-carga.ndjson | 1.000.000 | UTF-8 con BOM / CRLF |

Cada archivo contiene dos líneas JSON dañadas, una línea en blanco, dos
arranques y un último evento sin salto final. El manifiesto documenta los
recuentos, el tamaño y el desplazamiento del evento final.

Desde la raíz del proyecto en PowerShell:

```powershell
$fixtureDir = Join-Path $env:TEMP ('loglens-systemd-' + [guid]::NewGuid().ToString('N'))
node scripts/generate-systemd-journal-fixtures.mjs "$fixtureDir"
$env:LOGLENS_SYSTEMD_FIXTURES = $fixtureDir
npm run test:run -- scripts/systemd-journal-fixtures.test.mjs
Remove-Item Env:LOGLENS_SYSTEMD_FIXTURES
```

La prueba de carga lee el archivo desde disco, pasa por el worker de
importación, comprueba los datos del dashboard y abre el registro
`LOGLENS_SYSTEMD_EOF_PROBE` en la línea **1.000.003** del editor.
También se puede importar el archivo manualmente y abrir ese evento
desde **Errores más recientes**. Los tiempos automáticos no equivalen a
una medición de la sesión visual en el navegador.

### Resultado de referencia en Windows

Pasaron los dos casos de disco (35,16 s para la suite de volumen).
El archivo máximo ocupó 458.329.559 bytes: 1.000.000 eventos válidos,
10.311 errores, 23.016 avisos, 31.183 eventos de prioridad desconocida y
dos líneas dañadas. El editor localizó la línea 1.000.003 con filtros
simultáneos de servicio, arranque y nivel; la importación conservó solo
25 eventos de vista previa y leyó bloques de hasta 256 KiB.
