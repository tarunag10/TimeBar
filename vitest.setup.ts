import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are disabled, so Testing Library cannot auto-register cleanup.
afterEach(() => {
  cleanup();
});

// Node 22+ exposes an experimental global `localStorage` that is `undefined`
// unless the runtime is started with `--localstorage-file`. In the jsdom
// environment that global shadows jsdom's own Storage, so tests see
// `localStorage === undefined`. Install a deterministic in-memory Storage when
// no usable global Storage is present (no-op on Node 20 / browsers).
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const usableStorage = (() => {
  try {
    return typeof globalThis.localStorage?.getItem === 'function';
  } catch {
    return false;
  }
})();

if (!usableStorage) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
}
