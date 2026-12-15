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
