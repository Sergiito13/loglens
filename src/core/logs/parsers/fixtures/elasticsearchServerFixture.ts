/** Synthetic, no cluster identifiers or data from real installations. */
export function elasticsearchLine(fields: Record<string, unknown> = {}): string {
  return JSON.stringify({
    '@timestamp': '2026-01-02T03:04:05.001+01:00',
    'log.level': 'INFO',
    message: 'Synthetic server event',
    'ecs.version': '1.2.0',
    'service.name': 'ES_ECS',
    'event.dataset': 'elasticsearch.server',
    'process.thread.name': 'main',
    'log.logger': 'org.elasticsearch.node.Node',
    'elasticsearch.node.name': 'node-demo',
    'elasticsearch.cluster.name': 'demo-cluster',
    ...fields,
  });
}
