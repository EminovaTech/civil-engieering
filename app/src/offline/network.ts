/* Online unless the browser says otherwise or the demo switch in the top bar is off. */
import { useSyncExternalStore } from 'react';

const KEY = 'civiqms.offline';
const listeners = new Set<() => void>();
const browser = typeof window !== 'undefined';

export const isOnline = () => !browser || (navigator.onLine && sessionStorage.getItem(KEY) !== '1');

export function setOffline(offline: boolean) {
  sessionStorage.setItem(KEY, offline ? '1' : '0');
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export const useOnline = () => useSyncExternalStore(subscribe, isOnline);
