# FortiGate / FortiOS Traffic

Local raw key=value logs (one physical line per event), optionally in a syslog envelope. Only records with type=traffic, ten-digit logid and subtype are detected. Unknown actions are retained but never inferred as denied, and UTM blocks are separate. Eventtime seconds or nanoseconds and explicit timezone are parsed; zone-free date/time stays wall time. Counters are unsigned 64-bit decimal strings; exact sums are not throughput or deduplicated sessions. Rankings retain at most 512 values per field and show omissions; line parsing rejects malformed, duplicate or oversized records. No identity interpretation or transmission.

Official references: https://docs.fortinet.com/document/fortigate/8.0.0/fortios-log-message-reference/357866 and https://docs.fortinet.com/document/fortigate/7.6.6/fortios-log-message-reference/13/13-log-id-traffic-end-forward

Synthetic demo: examples/fortigate-traffic-dashboard-demo.log (RFC 5737 and RFC 3849 addresses; no production logs).
