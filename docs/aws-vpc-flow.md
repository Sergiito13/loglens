# AWS VPC Flow Logs

Importa texto UTF-8 sin comprimir (.log o .txt) con el formato predeterminado v2 de AWS. Cabecera opcional, exactamente en el orden oficial. No se admiten campos personalizados ni Parquet. Cada registro conserva su número de línea física, y el encabezado no cuenta. Los tiempos de inicio/final se interpretan como segundos Unix UTC.

ACCEPT y REJECT son decisiones de red, no ataques. NODATA y SKIPDATA son estados de captura; no se contabilizan como flujos aceptados, rechazados ni como bytes cero. Los contadores presentes se suman con precisión entera (BigInt), serializados como texto. Las clasificaciones retienen hasta 512 valores distintos y muestran los registros omitidos; el editor filtra el archivo completo.

- [Esquema oficial](https://docs.aws.amazon.com/vpc/latest/userguide/flow-log-records.html)
- [Ejemplos oficiales](https://docs.aws.amazon.com/vpc/latest/userguide/flow-logs-records-examples.html)

Demo sintética: docs/examples/aws-vpc-flow-dashboard-demo.log. No contiene datos de clientes y no necesita conectarse a AWS.
