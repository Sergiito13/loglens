# Windows DHCP Server audit (IPv4)
LogLens analiza de forma local los archivos nativos `DhcpSrvLog-*.log` y `.txt`. No es el canal Event Viewer DHCP Server ni el formato DHCPv6.
* Cabecera IPv4 obligatoria, con ocho columnas iniciales y sufijo nativo opcional (TransactionID, QResult, Probationtime, CorrelationID, Dhcid y extensiones hasta DnsRegError).
* Preámbulo inglés, leyenda de IDs, BOM UTF-8 y CSV con campos entrecomillados; filas físicas de una sola línea. Los campos vacíos permanecen vacíos; la longitud de cada fila debe coincidir con la cabecera; no se recupera información de otras filas.
* Fechas de origen conservadas literalmente: día/mes y siglo pueden ser ambiguos; no se atribuye zona horaria ni se dibuja una línea temporal absoluta.
* Las etiquetas de códigos se basan en la leyenda nativa del archivo; los códigos no catalogados se muestran numéricamente. Los códigos observados y descripciones literales no son severidades ni estado actual de concesiones. No se correlaciona por MAC, nombre de host, transacción ni IP.
* Los informes generan recuentos sin identificar hosts, MAC, IP, usuario, identificadores o descripciones. Los modos ejecutivo, técnico e incidencias mantienen las reglas de exportación existentes.
* Limitaciones: actualmente se valida texto UTF-8 (no detección de páginas de códigos ANSI), cabeceras nativas en inglés, IPv4, registros con cabecera.
* Demo sintética: [DhcpSrvLog-Mon.log](examples/DhcpSrvLog-Mon.log) (direcciones reservadas para documentación; no son registros de clientes reales).
## Referencias
* Microsoft [MS-DHCPM Glossary](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-dhcpm/a9d6a415-4de6-4058-befe-ca2e42764485).
* Microsoft [Set-DhcpServerAuditLog](https://learn.microsoft.com/en-us/powershell/module/dhcpserver/set-dhcpserverauditlog).
* [Microsoft Learn Q&A: ejemplo de auditoría IPv4](https://learn.microsoft.com/en-us/answers/questions/364703/dhcp-dynamic-updates-not-working-consistently).
* Microsoft [DHCP failover events](https://learn.microsoft.com/en-us/windows-server/networking/technologies/dhcp/dhcp-failover-events).


* [Ejemplo primario de cabecera y leyenda nativas reproducido por su operador](https://github.com/elastic/beats/issues/29221).
