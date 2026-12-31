# Tipos de informe personalizables

Desde cualquier dashboard de LogLens usa **Generar informe**. Se mantiene la cabecera con acción original y menú para generar directamente una versión anonimizada, sin mostrar primero la original.

- **Técnico detallado** (predeterminado): resumen, niveles/estados, error principal por agrupación exacta, picos, contexto por líneas físicas e indicadores específicos del formato.
- **Ejecutivo breve**: recuentos generales, señal principal con frecuencia y líneas, hasta cuatro indicadores específicos. El número de indicadores restantes se indica; no contiene mensajes ni contexto original por defecto. Puede activarse una sección adicional de forma explícita.
- **Incidentes**: resumen, recuentos, cronología de hasta cinco intervalos de mayor concentración ordenados por fecha, evidencias por líneas físicas, indicadores del formato y prioridades de revisión. No es una cronología completa ni determina causalidad, gravedad ni inexistencia de incidentes. Un aviso, stderr o decisión de firewall no se convierte automáticamente en error.

El selector nativo cambia la plantilla y restablece sus secciones recomendadas. Las casillas personalizan cada sección; el resumen y las notas de interpretación siempre permanecen. Si faltan fechas, contexto, indicadores o ranking verificable, se declara en la salida. Los errores sin fecha no entran en la cronología de intervalos. Las fechas sin zona horaria no se convierten en UTC ni fecha local supuesta, y la mezcla de fechas con/sin zona no permite una cronología absoluta.

Las tres plantillas consumen el mismo análisis de archivo completo y detalles existentes de los 39 formatos. Copiar Markdown, descargar original y la impresión/guardado PDF nativos utilizan el mismo texto que aparece en la vista previa; no hay servicio externo ni exportación automática.

En el informe anonimizado, selecciona plantilla y secciones sin montar la vista original. La redacción local ocurre antes de formatear el Markdown, únicamente para las secciones elegidas. No se conserva el nombre de origen en el informe exportado y se omite el contexto parcial; el nombre de descarga es fijo. Cambiar plantilla o sección invalida inmediatamente la vista previa anterior, cancela su worker y requiere revisar y confirmar la nueva salida antes de copiar, descargar o imprimir. Las reglas no garantizan anonimato y los valores desconocidos pueden quedar sin detectar; revisa todo antes de compartir. [Más sobre la redacción](anonymized-export.md).

No se modifica el archivo original, ni se añaden dependencias o destinos de transmisión de datos.
