# AWS CloudTrail (JSON)

Importa una copia local de un documento de eventos CloudTrail cuyo objeto raíz
contenga `Records`. Los documentos `.json.gz` deben descomprimirse previamente;
no se admiten listas JSON arbitrarias, eventos aislados, NDJSON, exportaciones
CSV ni Insights que no tengan la estructura mínima reconocida.

La detección se basa en contenido, no nombre. Admite eventos de la versión mayor
1 con `eventVersion`, `eventID`, `eventSource`, `eventName`, `eventTime` UTC,
`awsRegion` y tipo de `userIdentity`. El primer evento reconocible debe aparecer
completo dentro de los primeros 64 KiB para detectar un archivo grande. Una lista
vacía no identifica de forma inequívoca CloudTrail. El documento completo debe
ser JSON válido, con una única clave raíz Records. Elementos que no cumplan la
estructura se cuentan aparte, sin inventar sus datos.

El dashboard distingue eventos con un `errorCode` no vacío de eventos sin
código (esto último **no** implica éxito). La identidad se proyecta únicamente
como tipo; no se muestran ARNs, principalId, cuenta, IP, parámetros de solicitud
ni respuesta en el resumen. No se usa un código inferido a partir del mensaje.
El informe Markdown omite el contexto bruto; revisa aun así los datos antes de
compartirlos. Las horas se muestran en UTC.

Los filtros por servicio exacto, tipo de identidad exacto, código de error y
texto (acción, región o código) operan sobre todos los eventos válidos. El
registro #N corresponde a su orden original en Records, incluidos elementos
omitidos. El enlace abre su línea física en el editor original. Un JSON compacto
puede contener todos los eventos en una misma línea y el editor puede truncar
su vista de línea larga; no se inventan saltos de línea ni anclas por evento.

Límites: 16 MiB de documento descomprimido y 100.000 elementos. La vista previa
común retiene 25 entradas proyectadas; el dashboard conserva solo filas
normalizadas (no objetos JSON completos). Agrupación hasta 500 claves por
dimensión, mostrando top 10 e indicando cuándo es parcial. Los totales y
filtros de filas siguen completos dentro del límite del documento.

Toda la operación es pasiva: no llama a AWS, no necesita credenciales y no
realiza cambios. Las pruebas utilizan registros sintéticos, incluyendo un
documento compacto de 50.000 eventos.

Referencias oficiales:
- [Ejemplos de archivos de CloudTrail](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-log-file-examples.html)
- [Campos de los registros de CloudTrail](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-event-reference-record-contents.html)

