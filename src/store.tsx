import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { initialLibrary, restore, restoreDriverTransfer, type Library } from './model';
import { s, Button } from './ui';

const key = 'loudspeaker-designer-v1';
const Store = createContext<{ data: Library; save: (data: Library) => void } | null>(null);
export function useLibrary() {
  const store = useContext(Store);
  if (!store) throw Error('Library not loaded');
  return store;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Library>();
  const [error, setError] = useState('');
  const [transferMessage, setTransferMessage] = useState('');
  const latest = useRef<Library>(undefined);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!active) return;
        const defaults = initialLibrary();
        const loaded = raw === null ? defaults : restore(raw, { ...defaults, drivers: [] });
        latest.current = loaded;
        setData(loaded);
      })
      .catch(() => {
        if (active) setError('Could not load your library. Saved data was left untouched.');
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  function save(next: Library) {
    latest.current = next;
    setData(next);
    AsyncStorage.setItem(key, JSON.stringify(next))
      .then(() => setError(''))
      .catch(() => setError('Changes could not be saved. Export a backup before closing.'));
  }
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    async function receive(event: Event) {
      const { requestId, raw } = (event as CustomEvent<{ requestId: string; raw: string }>).detail ?? {};
      if (typeof requestId !== 'string' || typeof raw !== 'string') return;
      const reply = (ok: boolean, message: string) => {
        window.dispatchEvent(new CustomEvent('lsd:driver-import-result', { detail: { requestId, ok, message } }));
      };
      try {
        if (!latest.current) throw Error('The library is still loading.');
        const next = restoreDriverTransfer(raw, latest.current);
        // Commit to storage before acknowledging or rendering.
        await AsyncStorage.setItem(key, JSON.stringify(next));
        latest.current = next;
        setData(next);
        setError('');
        const message = 'Driver collection imported.';
        setTransferMessage(message);
        reply(true, message);
      } catch (e) {
        reply(false, (e as Error).message);
      }
    }
    document.documentElement.dataset.lsdDriverBridge = '1';
    window.addEventListener('lsd:driver-import', receive);
    return () => {
      delete document.documentElement.dataset.lsdDriverBridge;
      window.removeEventListener('lsd:driver-import', receive);
    };
  }, []);
  return (
    <View style={{ flex: 1 }}>
      {transferMessage ? (
        <View style={s.card}>
          <Text style={s.note}>{transferMessage}</Text>
          <Button label="Dismiss" onPress={() => setTransferMessage('')} />
        </View>
      ) : null}
      {error ? (
        <View style={s.card}>
          <Text style={s.error}>{error}</Text>
          <Button
            label="Retry"
            onPress={() => {
              setError('');
              if (data) save(data);
              else retry(attempt + 1);
            }}
          />
        </View>
      ) : null}
      {data ? <Store.Provider value={{ data, save }}>{children}</Store.Provider> : null}
    </View>
  );
}
