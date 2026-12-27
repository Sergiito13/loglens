# Linux Auditd

Se admiten copias de archivos nativos de auditoría Linux en texto UTF-8, sin envolver en syslog, con líneas que empiezan por `type=...` o `node=... type=...` y un identificador `msg=audit(segundos.milisegundos:serial):`. Admite `audit.log`, rotaciones no comprimidas `audit.log.N` y archivos `.txt`. No conecta a otros equipos, no activa reglas de auditoría y no ejecuta contenido. Usa datos sintéticos al compartir ejemplos.

Los registros físicos se agrupan por la tupla exacta (host explícito o ausencia de host, identificador completo). El tiempo Unix se muestra como UTC. Se admite intercalado de registros y se preserva el número de línea original. El editor permite seleccionar un evento completo incluso si sus líneas no son contiguas. Los recuentos por tipo y host son de registros físicos, no eventos distintos.

Se presentan los campos de resultado observados `success=yes/no`, `res=success/failed`, también en el campo estructurado msg de USER_/CRED_. El resultado agrupado puede ser éxito, fallo, contradictorio o sin resultado. No hay severidad deducida: un fallo observado no equivale por sí mismo a un error ni a un incidente. No se decodifican campos hexadecimales ni se extraen credenciales, reglas ni parámetros. El procesamiento es local como en el resto de LogLens.

Límites: se conservan hasta 50.000 claves exactas de eventos; si llegan más, se cuentan sus registros físicos, pero se muestran los eventos/resultados agrupados como parciales (sin estimar el número de eventos omitidos). Hasta 500 tipos y hosts, vista de 12 grupos de cada uno y 12 eventos recientes; vista previa de 25 registros, editor del archivo completo. Si faltase evidencia de origen, los eventos sin host no se vinculan con los que sí lo tienen. No se reconstruyen registros ausentes ni integridad/completitud del sistema de auditoría.

Referencia oficial: [Red Hat: Understanding Audit log files](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/7/html/security_guide/sec-understanding_audit_log_files).
