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


## Diagnóstico del dashboard

Los contadores distinguen registros válidos, errores con código explícito, denegaciones literales conocidas y registros sin código. La lista de denegaciones es conservadora y no exhaustiva: AccessDenied, AccessDeniedException, UnauthorizedOperation, Client.UnauthorizedOperation, AuthorizationError, AuthorizationErrorException y VpceAccessDenied. No identifica causas, personas ni ataques.

Las distribuciones de acceso y gestión leen únicamente los booleanos JSON readOnly y managementEvent; valores ausentes o no booleanos se muestran como no consta. Categoría y tipo proceden de eventCategory y eventType, sin deducirlos de los nombres. Los rankings de regiones, códigos, tipos y categorías retienen 500 claves y muestran hasta 8.

El contexto de identidad indica únicamente presencia de los campos ARN y principalId en userIdentity, sin conservar sus valores en la proyección. Los IDs de evento se cuentan por igualdad literal dentro de este documento: cantidad distinta, IDs repetidos y registros asociados. No se eliminan duplicados, no se muestran IDs en el resumen ni se enlazan documentos. Tampoco se retienen en los datos del informe.

El gráfico muestra intervalos UTC de duración uniforme, incluyendo huecos temporales, con recuento separado de errorCode. Las ventanas se alinean a minutos y los límites son semiabiertos. Los filtros y rankings abren las líneas físicas correspondientes a objetos Records, no las líneas inventadas por reformateo. En documentos compactos diferentes registros pueden compartir una misma línea; esta se selecciona una sola vez (la cifra del editor es líneas físicas, no registros). Filtrar una coincidencia no elimina del original otras estructuras que compartan la misma línea. En elementos omitidos se abre la primera línea disponible. Se mantienen los límites originales de importación y de proyección de campos.

Demo reproducible: ejecutar node scripts/generate-aws-cloudtrail-dashboard-demo.mjs. Todos los identificadores, horas y datos son sintéticos y no representan ninguna cuenta. No se usa un SDK, conexión de red, credenciales ni consultas AWS.
