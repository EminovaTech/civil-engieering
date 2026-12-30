/* Small key-value store on IndexedDB, so that queued work survives a reload. Memory where there is none (tests). */
const memory = new Map<string, unknown>();
let opened: Promise<IDBDatabase> | null = null;

const open = () => (opened ??= new Promise((resolve, reject) => {
  const request = indexedDB.open('civiqms', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('kv');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}));

async function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('kv', mode);
    const request = act(transaction.objectStore('kv'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
  });
}

const available = typeof indexedDB !== 'undefined';

export const read = async <T>(key: string): Promise<T | undefined> =>
  (available ? await run('readonly', (s) => s.get(key)) : memory.get(key)) as T | undefined;

export async function write(key: string, value: unknown) {
  if (available) await run('readwrite', (s) => s.put(value, key));
  else memory.set(key, value);
}
