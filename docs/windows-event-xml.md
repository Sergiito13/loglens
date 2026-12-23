# Windows Event Log (XML)

Importa una exportación XML de eventos de Windows, por ejemplo guardada desde
el Visor de eventos. El archivo puede contener un `Event`, una colección
`Events` o fragmentos `Event` consecutivos con su namespace oficial.
Se admiten UTF-8 y UTF-16 LE/BE con BOM. El archivo binario `.evtx`, XML
genérico, DTD, entidades personalizadas y XML mal formado no se admiten.

El procesamiento en Web Worker está acotado a **32 MiB de archivo original**;
el parser SAX no construye un DOM ni retiene todos los registros. Para
exportaciones mayores, divide la exportación por intervalo. El editor convierte
UTF-16 a UTF-8 solo en memoria al abrirlo, conservando las líneas, y mantiene su
límite existente de 1 MiB por línea (exportaciones indentadas recomendadas).
No modifica el archivo ni resuelve recursos externos.

Interpretación de System: proveedor, EventID, Level, TimeCreated.SystemTime,
Computer, Channel y EventRecordID. EventID se agrupa junto al proveedor, no
como identificador global. La gráfica solo incluye tiempos explícitos y válidos,
normalizados a UTC. Niveles 1/2 = críticos/errores, 3 = avisos, 4 = información,
5 = verbose y 0 = Log Always (no es error). Nivel ausente o personalizado
queda indicado como tal; no se infiere gravedad de EventID o del mensaje.
EventRecordID se conserva como texto para evitar pérdida de precisión.
RenderingInfo.Message puede no estar presente; no se inventa uno.

El dashboard tiene cuatro métricas, actividad temporal, proveedores,
identificadores, equipos, canales y severidades. Los rankings se limitan a
500 grupos por dimensión y muestran hasta 12, indicando los eventos fuera
del límite; los totales incluyen todos los eventos válidos. Cada fila lleva
a la primera aparición del grupo en el XML original. El editor es de líneas
físicas: su búsqueda es textual y la inspección estructurada solo aparece
cuando una línea contiene un evento completo. No se presentan filtros de
registro engañosos para XML multilínea. Los mensajes y EventData no se muestran
en las tarjetas ni rankings. Se retienen como máximo 25 previews en el
resultado de análisis. El contador de líneas físicas es separado del número
de eventos válidos u omitidos (estructura incompleta dentro de XML bien formado).

Ejemplo sintético: [windows-event.example.xml](samples/windows-event.example.xml).
Referencia: [Microsoft Event Schema](https://learn.microsoft.com/en-us/windows/win32/wes/eventschema-systempropertiestype-complextype).

Validaciones: detector, BOM, namespaces, prefijos, eventos multilínea,
rechazo de DTD/XML mal formado, niveles personalizados, Record ID de gran
precisión, 50.000 eventos sintéticos y límites de cardinalidad, dashboard y
navegación por línea. No se usan registros reales ni datos de terceros.

Validación local de la fase 5: 763 pruebas aprobadas (13 omitidas existentes),
ESLint, TypeScript/Vite y auditoría de dependencias de producción sin
vulnerabilidades observadas. Edge aislado con la aplicación compilada: cuatro
tarjetas y cinco rankings sin desbordamiento a 1440×900, 768×1024 y 390×844;
exportación UTF-16 sintética y apertura exacta de la línea 502 en el editor.
