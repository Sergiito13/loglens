import { describe, expect, it } from 'vitest';
import { detectKubernetesEvents, scanEventList } from './kubernetesEventsSyntax';

const event = {
  kind: 'Event', apiVersion: 'v1', type: 'Warning', reason: 'FailedScheduling',
  involvedObject: { kind: 'Pod', name: 'demo' },
  message: 'Quoted "} ], items" then line\nnext',
};
describe('Kubernetes Events detection', () => {
  it('recognizes native list variants and an explicit empty EventList', () => {
    expect(detectKubernetesEvents(JSON.stringify({ apiVersion: 'v1', items: [event], kind: 'List' }, null, 2), false)).toBe(true);
    expect(detectKubernetesEvents('\uFEFF{"apiVersion":"events.k8s.io/v1","kind":"EventList","items":[]}', false)).toBe(true);
  });

  it('does not recognize other Kubernetes resources or JSON lines as event lists', () => {
    expect(detectKubernetesEvents(JSON.stringify({ apiVersion: 'v1', items: [{ kind: 'Pod' }], kind: 'List' }), false)).toBe(false);
    expect(detectKubernetesEvents(JSON.stringify(event), false)).toBe(false);
    expect(detectKubernetesEvents('{"kind":"EventList","items":[]} extra', false)).toBe(false);
  });

  it('recognizes a prefix whose kind appears after the items', () => {
    const prefix = '{"apiVersion":"v1","items":[' + JSON.stringify(event) + ',{"type":';
    expect(detectKubernetesEvents(prefix, true)).toBe(true);
    expect(detectKubernetesEvents(prefix, false)).toBe(false);
  });

  it('finds original byte-independent character spans, ignoring escaped syntax', () => {
    const input = JSON.stringify({ metadata: { items: ['ignored'] }, items: [event, null, event] }, null, 2);
    const items: unknown[] = [];
    scanEventList(input, (start, end) => items.push(JSON.parse(input.slice(start, end))));
    expect(items).toEqual([event, null, event]);
  });
});
