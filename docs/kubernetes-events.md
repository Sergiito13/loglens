# Kubernetes Events en LogLens

Exporta una captura de solo lectura y arrastra el archivo JSON a LogLens:

```sh
kubectl events -A -o json > k8s-events.json
```

Para reducir la captura a un namespace: `kubectl events -n mi-namespace -o json`.
En Windows PowerShell, usa `kubectl events -A -o json | Set-Content -Encoding utf8 k8s-events.json`
para evitar guardar el archivo como UTF-16. Si `kubectl events` indica «No events found»,
puede no generar contenido.

- Se admite un solo documento UTF-8 de hasta **16 MiB**, con `EventList` de `v1`
  o `events.k8s.io/v1`, y el `List` de `kubectl get events -A -o json` si
  contiene eventos identificables. No se admiten YAML, capturas `--watch`,
  logs de contenedor ni auditoría del API server.
- El resumen separa objetos Event de ocurrencias reportadas por Kubernetes.
  Usa el contador de la serie, el contador legado o una ocurrencia si no hay contador.
  Los rankings muestran hasta diez grupos de avisos, ordenados por objetos Event.
- Se puede filtrar por tipo y namespace exacto, y buscar por motivo, recurso o
  primeros 512 caracteres de mensaje. El editor abre el JSON original en la
  línea de inicio del evento. En JSON compacto, varios eventos pueden compartir línea.
- Los objetos que no tienen estructura de evento se contabilizan aparte; una
  exportación truncada o JSON malformado se rechaza. Los timestamps sin fecha
  utilizable aparecen sin hora. El archivo se analiza en el navegador; LogLens
  no lo sube ni se conecta al clúster.

Referencias: [comando kubectl events](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_events/),
[Event en core/v1](https://kubernetes.io/docs/reference/kubernetes-api/core/event-v1/) y
[Event en events.k8s.io/v1](https://kubernetes.io/docs/reference/kubernetes-api/events/event-v1/).
