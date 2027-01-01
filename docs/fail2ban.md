# Fail2ban — registros nativos

Admite archivos del formato de registro de archivo predeterminado de Fail2ban: fecha local con milisegundos, logger fail2ban o su submódulo, PID, nivel y mensaje. No se interpreta journal, syslog, formatos personalizados o extendidos ni trazas multilínea. Los niveles registrados se conservan; Found no se convierte en ERROR.

- Found: coincidencia de filtro observada (no un intento de autenticación único ni un ataque probado).
- Ban, Unban, Restore Ban, Reban y Repeal Ban: avisos del módulo actions. Los avisos no prueban ejecución exitosa de comandos de firewall ni permiten deducir bloqueos activos, duración o incidentes únicos.
- Otros registros: mensajes nativos no incluidos en esas categorías.
- Los identificadores de origen pueden ser distintos de IP. Los filtros del editor son exactos; se preserva el número de línea física.
- La hora original Found se muestra cuando está presente; ninguna hora se presume UTC. El dashboard no calcula series temporales ni estado de bloqueo.
- Rankings: hasta 512 valores distintos por dimensión, se muestran ocho; los registros fuera del límite se indican. Últimos ocho eventos en orden físico. La línea máxima es de 65.536 caracteres y los identificadores extraídos están acotados. El archivo original permanece intacto.
- Procesamiento local. La exportación anonimizada de registros conserva solo hora, nivel y categoría; omite líneas no interpretadas, PID, módulo, jail, sujeto y mensaje. El informe original puede incluir el texto del error; los informes anonimizados Markdown, HTML y CSV omiten texto libre del mensaje, así como el contexto si corresponde; revisar manualmente cualquier exportación antes de compartir.

Fuentes oficiales: [formato de logger](https://github.com/fail2ban/fail2ban/blob/master/fail2ban/helpers.py), [coincidencias de filtro](https://github.com/fail2ban/fail2ban/blob/master/fail2ban/server/filter.py), [avisos de acciones](https://github.com/fail2ban/fail2ban/blob/master/fail2ban/server/actions.py), [configuración](https://github.com/fail2ban/fail2ban/blob/master/config/fail2ban.conf).

Ejemplo sintético: [fail2ban-dashboard-demo.log](examples/fail2ban-dashboard-demo.log).
