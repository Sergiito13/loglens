import { expect, it, vi } from 'vitest';
import { TableSession } from './tableSession';

it('routes Access pages, ignores stale replies and cancels the active query', () => {
  const worker = { onmessage: null as null | ((event: { data: unknown }) => void), postMessage: vi.fn(), terminate: vi.fn() };
  const session = new TableSession(worker as unknown as Worker);
  const a = vi.fn();
  const b = vi.fn();
  const cancelA = session.queryAccess({ text: '', status: '5xx' }, 0, a);
  const cancelB = session.queryAccess({ text: 'health', method: 'GET', status: 503 }, 1, b);
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    type: 'queryAccess', id: 2, page: 1, query: { text: 'health', method: 'GET', status: 503 },
  });
  cancelA();
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  worker.onmessage?.({ data: { type: 'page', id: 1, rows: [], total: 0 } });
  expect(a).not.toHaveBeenCalled();
  expect(b).not.toHaveBeenCalled();
  worker.onmessage?.({ data: { type: 'page', id: 2, rows: [], total: 1 } });
  expect(b).toHaveBeenCalledOnce();
  cancelB();
  expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'cancelQuery', id: 2 });
  session.close();
  expect(worker.terminate).toHaveBeenCalledOnce();
});
