# Exportación anonimizada (redacción local)

En el explorador, el botón **Exportar** abre dos opciones: **Exportar original** conserva la descarga del tramo cargado y su nombre anterior; **Exportar anonimizado** permite revisar una copia redactada antes de descargarla. El tramo son las líneas físicas cargadas (incluido contexto abierto), no todas las coincidencias que aún no se han cargado; conserva el orden, sin insertar líneas ocultas. La opción de archivo completo es explícita, incluye líneas fuera de filtros y solo admite texto UTF-8 válido de hasta 4 MiB. Si el archivo es grande, utiliza el tramo. Una línea parcial bloquea la exportación del tramo, nunca se trunca silenciosamente.

En el informe Markdown las dos opciones mantienen el informe original y permiten exportar su copia redactada. Se aplica la redacción a cadenas del informe **antes** del escape Markdown, se omite el nombre del archivo y el contexto parcial. Los recuentos se mantienen, aunque los nombres de categorías puedan quedar agrupados por redacción. Los nombres de descarga redactados son fijos y no incluyen el nombre original. El portapapeles de Markdown original sigue siendo explícito.

Reglas automáticas en un Web Worker:
- IPv4 decimal e IPv6 textual (incluidas direcciones comprimidas, con zona y puertos entre corchetes): sustitución por [IP].
- Correos en texto reconocible: [EMAIL].
- Valores de query sensibles con claves literales o una capa de percent-encoding, como password, token, access_token, api_key, signature.
- Cabeceras de autorización y cookies (resto de línea en texto libre), esquemas Bearer/Basic, credenciales de URL y JWT con prefijo eyJ.
- Campos JSON sensibles (incluidos contenedores completos, claves escapadas JSON y valores entrecomillados) y pares clave=valor / clave:valor en texto libre. Claves como password, passwd, pwd, passphrase, secret, client_secret, api_key, access_key, token, refresh_token, session_id, authorization, cookie, credentials, username, user, email, signature, code. Los guiones, puntos y subrayados no cambian la comparación de clave. No se serializa JSON completo: otros valores numéricos conservan representación original.
- Los recuentos son sustituciones por regla, no identidades ni secretos únicos. Una regla puede consumir una región que contiene otras coincidencias; los números no representan exhaustividad.

Límites: el enfoque es redactar, **no una garantía de anonimato**. Puede ocultar valores inocuos (por ejemplo code o una versión que coincide con IPv4), y puede no detectar nombres, rutas, dominios, identificadores, secretos sin contexto, datos binarios/comprimidos, claves personalizadas, codificaciones múltiples, objetos embebidos y escapes no estándar, encabezados plegados o formatos de texto ambiguos. No debe compartirse información de alto riesgo sin revisión manual. Los logs redactados pueden dejar de ser analizables por su formato original en casos de redacción conservadora; se mantienen saltos de línea y orden cuando es posible. El archivo completo preserva separadores originales (salvo redacción); el tramo usa LF y no incluye numeración adicional. No se conservan mapas de reidentificación.

Máximo 4 MiB de bytes para archivo completo y 4 Mi de caracteres de entrada/salida; no se exportan resultados parciales por exceder el límite. El worker se termina al cerrar o cambiar alcance; la vista previa muestra toda la salida redactada, nunca los valores de entrada del worker. La descarga requiere confirmación manual tras revisar y un clic independiente. Sin servidor, transmisión, telemetría ni nuevas dependencias. Los originales no se modifican.

Demo sintética: [anonymized-export-demo.log](samples/anonymized-export-demo.log). Las direcciones son de documentación y todos los tokens/correos son ficticios.
