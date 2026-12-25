# SQL Server ERRORLOG

Importa una copia local autorizada de la bitácora nativa de Database Engine: `ERRORLOG`, `ERRORLOG.1`, etc., o una copia `.log`/`.txt`. No se conecta a SQL Server, no ejecuta consultas y no requiere credenciales.

Prueba primero la [muestra sintética](samples/sql-server.example.log).

Admite UTF-8 y UTF-16 con BOM (hasta 32 MiB para la conversión local; para archivos mayores usa una copia UTF-8). El número de línea física se conserva; el índice del editor UTF-16 trabaja sobre la copia textual UTF-8. Las fechas conservan los milisegundos y representan la hora del servidor sin zona conocida. El gráfico no supone UTC.

El parser interpreta el encabezado con fecha/hora, proceso Server, Logon, Backup o SPID, y mensaje. Los diagnósticos ingleses explícitos `Error: número, Severity: nivel, State: estado` se clasifican por severidad 0–10 (información) y 11–25 (error). Los demás mensajes quedan sin severidad, incluso si contienen palabras de error. No se asigna la severidad de un diagnóstico a una línea posterior con el mismo proceso o fecha. Líneas sin encabezado, incluyendo continuaciones sin delimitador verificable, se conservan como incidencias y no se convierten en registros inventados. No admite SQL Server Agent, trazas binarias, auditorías SQL ni logs localizados con otra sintaxis diagnóstica.

El dashboard muestra conteos, hora del servidor, procesos, códigos, niveles y últimos errores. Los grupos se limitan a 500 por dimensión y los errores recientes a diez; los totales incluyen todos los registros válidos. El editor permite filtros exactos y navegación por línea.

Referencias: [Ver el registro de errores de SQL Server](https://learn.microsoft.com/en-us/sql/tools/configuration-manager/viewing-the-sql-server-error-log), [Severidades del Motor de base de datos](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-error-severities). Implementación independiente; los registros de ejemplo son completamente sintéticos y no incluyen datos de servidores, usuarios o credenciales reales.
