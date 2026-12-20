import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { fontFamily } from './ui';

type ToastKind = 'error' | 'warning';
type ToastOptions = { key?: string; retry?: () => void };
type Toast = ToastOptions & { id: string; message: string; kind: ToastKind };
const ToastContext = createContext<{
  show: (message: string, kind?: ToastKind, options?: ToastOptions) => void;
  dismiss: (id: string) => void;
} | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw Error('Toast provider is missing.');
  return context;
}

function ToastCard({ toast, dismiss }: { toast: Toast; dismiss: (id: string) => void }) {
  useEffect(() => {
    if (toast.retry) return;
    const timer = setTimeout(() => dismiss(toast.id), 6000);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);
  return (
    <View style={{ backgroundColor: '#202020', borderLeftWidth: 4, borderLeftColor: toast.kind === 'error' ? '#ef7777' : '#f5bd52', padding: 14, gap: 8, elevation: 6 }}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ color: 'white', fontFamily, fontSize: 15, lineHeight: 22 }}>
        <Text style={{ fontWeight: '700' }}>{toast.kind === 'error' ? 'Error' : 'Warning'}{'\n'}</Text>
        {toast.message}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => { dismiss(toast.id); toast.retry?.(); }} style={{ alignSelf: 'flex-end', padding: 8 }}>
        <Text style={{ color: 'white', fontFamily, fontWeight: '700' }}>{toast.retry ? 'Retry' : 'Dismiss'}</Text>
      </Pressable>
    </View>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: string) => setToasts((previous) => previous.filter((toast) => toast.id !== id)), []);
  const show = useCallback((message: string, kind: ToastKind = 'error', options?: ToastOptions) => {
    const id = options?.key ?? `${kind}:${message}`;
    setToasts((previous) => [...previous.filter((toast) => toast.id !== id), { ...options, id, message, kind }]);
  }, []);
  const context = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  const active = toasts.find((toast) => !toast.retry);
  const visible = toasts.filter((toast) => toast.retry || toast === active);
  return (
    <ToastContext.Provider value={context}>
      {children}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: 8, left: 12, right: 12, alignItems: 'center', zIndex: 1000 }}>
        <View pointerEvents="box-none" style={{ width: '100%', maxWidth: 480, gap: 8 }}>
          {visible.map((toast) => <ToastCard key={toast.id} toast={toast} dismiss={dismiss} />)}
        </View>
      </View>
    </ToastContext.Provider>
  );
}
