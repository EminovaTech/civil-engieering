import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { discard, enqueue, flush, pending, type Op } from './queue';

const add = (user: string, label: string) => enqueue(user, { method: 'POST', path: `/${label}`, label });

describe('field queue', () => {
  it('keeps changes while the server is unreachable, then sends them in order with stable keys', async () => {
    await add('a', 'one');
    await add('a', 'two');
    const keys = (await pending('a')).map((o) => o.key);
    await flush('a', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await pending('a')).toHaveLength(2);
    const sent: Op[] = [];
    await flush('a', async (op) => { sent.push(op); });
    expect(sent.map((o) => o.key)).toEqual(keys);
    expect(await pending('a')).toHaveLength(0);
  });

  it('keeps a refused change with its reason and carries on', async () => {
    await add('b', 'bad');
    await add('b', 'good');
    await flush('b', (op) => (op.label === 'bad' ? Promise.reject(new ApiError(422, 'NO', 'Not possible')) : Promise.resolve()));
    const [left, ...rest] = await pending('b');
    expect(left).toMatchObject({ label: 'bad', error: 'Not possible' });
    expect(rest).toHaveLength(0);
    await discard('b', left.key);
    expect(await pending('b')).toHaveLength(0);
  });

  it('never sends the queue of another person', async () => {
    await add('c', 'mine');
    const sent: Op[] = [];
    await flush('d', async (op) => { sent.push(op); });
    expect(sent).toHaveLength(0);
    expect(await pending('c')).toHaveLength(1);
  });
});
