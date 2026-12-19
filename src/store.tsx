import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { initialLibrary, restore, type Library } from './model';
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
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!active) return;
        const defaults = initialLibrary();
        setData(raw === null ? defaults : restore(raw, { ...defaults, drivers: [] }));
      })
      .catch(() => {
        if (active) setError('Could not load your library. Saved data was left untouched.');
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  function save(next: Library) {
    setData(next);
    AsyncStorage.setItem(key, JSON.stringify(next))
      .then(() => setError(''))
      .catch(() => setError('Changes could not be saved. Export a backup before closing.'));
  }
  return (
    <View style={{ flex: 1 }}>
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
