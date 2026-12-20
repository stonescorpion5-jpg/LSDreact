import { readLibrary, writeLibrary } from './lib/libraryStorage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { emptyLibrary, initialLibrary, restore, restoreDriverTransfer, type Library } from './model';
import { useToast } from './toast';
import { s, Button } from './ui';

const Store = createContext<{ data: Library; save: (data: Library) => void } | null>(null);
export function useLibrary() {
  const store = useContext(Store);
  if (!store) throw Error('Library not loaded');
  return store;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Library>();
  const { show, dismiss } = useToast();
  const [transferMessage, setTransferMessage] = useState('');
  const latest = useRef<Library>(undefined);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    readLibrary()
      .then(async (raw) => {
        if (!active) return;
        const warn = (message: string) => { if (active) show(message, 'warning'); };
        const loaded = raw === null
          ? await initialLibrary(warn)
          : restore(raw, emptyLibrary(), warn);
        if (!active) return;
        latest.current = loaded;
        setData(loaded);
      })
      .catch(() => {
        if (active) show('Could not load your library. Saved data was left untouched.', 'error', { key: 'library-load', retry: () => retry((value) => value + 1) });
      });
    return () => {
      active = false;
    };
  }, [attempt, show]);
  function save(next: Library) {
    latest.current = next;
    setData(next);
    writeLibrary(JSON.stringify(next))
      .then(() => dismiss('library-save'))
      .catch(() => show('Changes could not be saved. Export a backup before closing.', 'error', { key: 'library-save', retry: () => { if (latest.current) save(latest.current); } }));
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
        let base: Library;
        let next: Library;
        // Commit to storage before acknowledging. If another local edit completed
        // while storage was writing, merge the received drivers into that edit.
        do {
          base = latest.current!;
          next = restoreDriverTransfer(raw, base, (message) => show(message, 'warning'));
          await writeLibrary(JSON.stringify(next));
        } while (latest.current !== base);
        latest.current = next;
        setData(next);
        dismiss('library-save');
        const message = 'Driver collection imported.';
        setTransferMessage(message);
        reply(true, message);
      } catch (e) {
        show((e as Error).message);
        reply(false, (e as Error).message);
      }
    }
    document.documentElement.dataset.lsdDriverBridge = '1';
    window.addEventListener('lsd:driver-import', receive);
    return () => {
      delete document.documentElement.dataset.lsdDriverBridge;
      window.removeEventListener('lsd:driver-import', receive);
    };
  }, [show, dismiss]);
  return (
    <View style={{ flex: 1 }}>
      {transferMessage ? (
        <View style={s.card}>
          <Text style={s.note}>{transferMessage}</Text>
          <Button label="Dismiss" onPress={() => setTransferMessage('')} />
        </View>
      ) : null}
      {data ? <Store.Provider value={{ data, save }}>{children}</Store.Provider> : null}
    </View>
  );
}
