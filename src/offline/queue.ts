/* Changes made in the field, sent in order, each with its own idempotency key. A queue belongs to its author. */
import { ApiError } from '../api/client';
import { read, write } from './store';

export interface Op {
  key: string;
  method: 'POST' | 'PATCH';
  path: string;
  body?: Record<string, unknown> | Blob;
  /** What the person did, for the queue list. */
  label: string;
  /** Set when the server refused the change. */
  error?: string;
}

export type Send = (op: Op) => Promise<unknown>;

const keyOf = (userId: string) => `queue/${userId}`;
export const pending = async (userId: string) => (await read<Op[]>(keyOf(userId))) ?? [];

/* Changes to the stored list run one after the other. */
let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const next = chain.then(task, task);
  chain = next.catch(() => {});
  return next;
};
const edit = (userId: string, change: (ops: Op[]) => Op[]) => serial(async () => write(keyOf(userId), change(await pending(userId))));

export const enqueue = (userId: string, op: Omit<Op, 'key'>) => edit(userId, (ops) => [...ops, { ...op, key: crypto.randomUUID() }]);
export const discard = (userId: string, key: string) => edit(userId, (ops) => ops.filter((o) => o.key !== key));

let flushing: Promise<void> = Promise.resolve();

async function drain(userId: string, send: Send) {
  for (;;) {
    const op = (await pending(userId)).find((o) => !o.error);
    if (!op) return;
    try {
      await send(op);
      await discard(userId, op.key);
    } catch (e) {
      const refused = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401;
      if (!refused) return;
      await edit(userId, (ops) => ops.map((o) => (o.key === op.key ? { ...o, error: e.message } : o)));
    }
  }
}

/**
 * Sends what is waiting, one run at a time. Stops when the server cannot be reached; keeps refused
 * changes with the reason.
 */
export function flush(userId: string, send: Send): Promise<void> {
  flushing = flushing.then(() => drain(userId, send)).catch(() => {});
  return flushing;
}
