# Suricata EVE JSON

Importa una copia local de eve.json (un objeto JSON nativo por línea, no un
array ni un documento indentado), con extensión .json, .jsonl, .ndjson, .log
o .txt. No requiere conectar a Suricata, capturar tráfico, enviar datos,
consultar reputaciones ni abrir direcciones, URLs o archivos referidos en el
log. Se procesan los registros pasivamente en el navegador.

La detección valida el tipo y el bloque EVE correspondiente, la fecha con
zona explícita y los componentes IP/protocolo de la tupla en registros de red. Para detectar el formato se requiere flow_id válido salvo tipos
  nativamente sin flujo (stats, arp, drop, anomaly) o una alerta con gid y
  signature_id explícitos.
Para stats se exige uptime y al menos un objeto de contador nativo; ARP
utiliza el bloque ARP y sus campos explícitos. Las alertas necesitan evidencia
de firma o prioridad nativa. Los campos opcionales incorrectos se ignoran
(no se inventa una identidad, prioridad, acción ni veredicto). Tipos reconocidos
incluyen alert, flow, netflow, http, dns, tls, fileinfo, anomaly, drop, stats
y varios protocolos nativos. Se admiten IPv4 e IPv6. Exportaciones personalizadas,
preprocesadas o tipos nuevos pueden no detectarse. No se interpreta PCAP ni
se reconstruyen sesiones a partir de paquetes.

## Dashboard

- Registros EVE válidos, alertas, alertas de prioridad 1 y acción explícita
  blocked. Una coincidencia de regla no confirma un ataque. La acción de la
  regla (allowed/blocked) y el veredicto final del paquete (alert/pass/drop)
  son distintos; se cuentan únicamente los campos explícitos de alertas.
- Actividad UTC por tramos, distinguiendo prioridad 1, otras alertas y
  registros sin alerta. Las horas originales con o sin dos puntos en el
  offset se convierten a UTC, con precisión visual de milisegundos.
- Rankings por tipo, prioridad, firma textual, categoría, IP origen/destino,
  protocolo, acción, veredicto y flow_id. La dirección del registro no
  designa necesariamente a un atacante. Hasta 500 claves y 8 filas por
  ranking; las claves no retenidas se declaran como límite parcial, pero los
  totales y los filtros se calculan sobre el archivo completo.
- Correlación literal por entero uint64 (token numérico original, sin
  conversión a Number para conservar los IDs superiores a 2^53). Una clave flow_id duplicada dentro del mismo objeto, fuera del rango o de
  tipo distinto no se proyecta. Un flow_id permite abrir sus alertas y telemetría
  en este archivo; no implica certeza de sesión única entre sensores o
  exportaciones. No se deduplican registros ni se infiere causalidad.
- Las tarjetas y rankings interactivos abren coincidencias exactas en el
  editor; cada alerta reciente abre su línea física original y permite
  filtrar su flow_id. Se admite búsqueda local por firma, protocolo, IP o
  flow_id, y extracción del informe común, donde las alertas son estadísticas
  explícitas, no errores de aplicación inferidos de un mensaje o estado HTTP.
- Se limita cada línea interpretada a 1 MiB y la vista previa a 25 registros.
  Los rankings no guardan paquetes, cargas útiles ni objetos completos. Los
  detalles textuales proyectados se acotan a 512 caracteres. Revisa los
  datos del informe antes de compartirlos.

Demo determinista: node scripts/generate-suricata-eve-dashboard-demo.mjs.
Todos los registros son sintéticos; se usan rangos reservados para documentación
y el dominio .example, sin conexiones reales. El demo incluye solicitudes,
flujos, estadísticas, alertas de distintas prioridades, discrepancia entre
acción y veredicto, y una línea malformada.

Fuentes de formato:

- [Suricata 8.0.8, EVE JSON Format](https://docs.suricata.io/en/suricata-8.0.8/output/eve/eve-json-format.html)
- [Suricata 8, EVE JSON Output](https://docs.suricata.io/en/suricata-8.0.0/output/eve/eve-json-output.html)


## Validación reproducible

- Base de integración: develop 96cee326 (incluye Zeek Conn). Suite focal
  Suricata + Zeek: 40 pruebas, todas aprobadas. Suite global monoworker:
  1057 aprobadas y 13 omitidas (215 archivos aprobados y 6 omitidos).
  Build TypeScript/Vite y lint completos sin errores. Vite mantiene el aviso
  por tamaño del chunk común que ya presenta el proyecto.
- Demo final: 320 eventos válidos, 1 línea malformada, 31 alertas, 15 alertas
  de prioridad 1, 10 acciones de regla blocked y 14 veredictos drop.
  Generación repetida con SHA-256 idéntico. En Edge local aislado se comprobaron
  10 drilldowns reales, los recuentos contra el propio demo, la línea física
  de alerta más reciente, la correlación y el informe. Sin solicitudes de red
  externas ni excepciones de página; anchura móvil 390 px sin desbordamiento.
