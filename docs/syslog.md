# Importar Syslog

LogLens analiza archivos de texto UTF-8 con un registro por línea. Importa una copia del registro como `syslog`, `messages`, `.log` o `.txt`.
Los archivos rotados o comprimidos deben descomprimirse previamente. Prueba con la [muestra sintética](samples/syslog.example.log).

## Variantes admitidas

- RFC 5424, versión 1: PRI, fecha con zona explícita (o NILVALUE), hostname, aplicación, identificador de proceso, identificador de mensaje, datos estructurados y mensaje opcional.
- RFC 3164: cabecera clásica con mes, día, hora y hostname. Se reconocen también las exportaciones locales habituales con etiqueta de programa y PID, aunque no conserven PRI.
- Si falta PRI, no se deduce la severidad de las palabras del mensaje. Si falta año o zona, no se inventa una fecha absoluta. Los registros siguen contando en el resumen y son navegables en el editor, pero no entran en la gráfica UTC.
- No se interpretan tramas de transporte, mensajes multilínea, archivos binarios, registros comprimidos ni formatos personalizados.

## Dashboard y editor

Las cuatro tarjetas muestran eventos, avisos (severidad 4), errores (0–3) y hosts conocidos. Los ocho niveles y la facility se calculan a partir de PRI; el nivel desconocido se muestra por separado.
La gráfica utiliza las fechas absolutas de RFC 5424 normalizadas a UTC. Al seleccionar un pico, abre solamente eventos de severidad 0–3 en el intervalo correspondiente.
Los rankings por host, servicio, severidad y facility enlazan con líneas originales y filtros exactos. El editor permite buscar texto y examinar PRI, datos estructurados, IDs y mensaje sin modificar el archivo.

Los recuentos generales incluyen todo el archivo. Se siguen hasta 500 hosts y 500 servicios distintos en memoria, mostrando hasta 12 por ranking; se informa de los eventos de grupos no registrados. Los nombres no incluidos en el ranking pueden buscarse con los filtros de texto del editor.
Se retienen hasta 25 registros de vista previa; la navegación vuelve a leer el archivo de manera local.

El archivo no sale del navegador. Los nombres y mensajes pueden contener información sensible; revisa cualquier captura antes de compartirla.

Fuentes: [RFC 3164](https://www.rfc-editor.org/rfc/rfc3164) y [RFC 5424](https://www.rfc-editor.org/rfc/rfc5424).
