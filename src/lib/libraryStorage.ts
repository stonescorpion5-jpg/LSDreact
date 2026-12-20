import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const key = 'loudspeaker-designer-v1';
const databaseName = 'loudspeaker-designer';
const storeName = 'libraries';
let opening: Promise<IDBDatabase> | undefined;
let writes = Promise.resolve();

function openDatabase(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Close other LSDReact tabs and retry storage initialization.'));
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        opening = undefined;
      };
      resolve(database);
    };
  }).catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

async function readWebLibrary(): Promise<string | null> {
  const database = await openDatabase();
  const stored = await new Promise<string | undefined>((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(key);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error ?? Error('Could not read the library.'));
    transaction.onabort = () => reject(transaction.error ?? Error('Library reading was interrupted.'));
  });
  if (typeof stored === 'string') return stored;
  // Read the previous localStorage-backed library only on initial migration.
  // Keep the legacy copy for recovery and recheck within the write transaction
  // in case another tab migrated or saved while we read it.
  const legacy = await AsyncStorage.getItem(key);
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.get(key);
    let raw: string | null = null;
    request.onsuccess = () => {
      if (typeof request.result === 'string') raw = request.result;
      else if (legacy !== null) {
        raw = legacy;
        store.put(legacy, key);
      }
    };
    transaction.oncomplete = () => resolve(raw);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? Error('Library migration was interrupted.'));
  });
}

export async function readLibrary(): Promise<string | null> {
  return Platform.OS === 'web' ? readWebLibrary() : AsyncStorage.getItem(key);
}

async function writeWebLibrary(raw: string): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put(raw, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? Error('Library storage was interrupted.'));
  });
}

export function writeLibrary(raw: string): Promise<void> {
  // Serialize writes so an earlier save cannot finish after a later save.
  const next = writes.catch(() => {}).then(() =>
    Platform.OS === 'web' ? writeWebLibrary(raw) : AsyncStorage.setItem(key, raw),
  );
  writes = next;
  return next;
}
