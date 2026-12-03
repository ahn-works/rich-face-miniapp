import { create } from 'zustand';
import { useEffect } from 'react';

interface ToastItem {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'warn';
}
interface ToastStore {
  items: ToastItem[];
  push: (message: string, tone?: ToastItem['tone']) => void;
  remove: (id: number) => void;
}

const useToastStore = create<ToastStore>((set) => ({
  items: [],
  push: (message, tone = 'default') =>
    set((s) => ({ items: [...s.items, { id: Date.now() + Math.random(), message, tone }] })),
  remove: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));

/** 어디서든 호출 가능한 토스트 (alert 대체) */
export function toast(message: string, tone?: ToastItem['tone']) {
  useToastStore.getState().push(message, tone);
}

function ToastRow({ item }: { item: ToastItem }) {
  const remove = useToastStore((s) => s.remove);
  useEffect(() => {
    const t = setTimeout(() => remove(item.id), 2200);
    return () => clearTimeout(t);
  }, [item.id, remove]);

  const color =
    item.tone === 'success' ? 'var(--green)' : item.tone === 'warn' ? 'var(--red)' : 'var(--text-strong)';
  return (
    <div
      className="rise"
      style={{
        background: 'var(--surface)',
        color: 'var(--text-strong)',
        borderLeft: `3px solid ${color}`,
        borderRadius: 12,
        padding: '12px 16px',
        fontSize: 14,
        fontWeight: 500,
        boxShadow: 'var(--shadow-float)',
        pointerEvents: 'auto',
      }}
    >
      {item.message}
    </div>
  );
}

export function Toaster() {
  const items = useToastStore((s) => s.items);
  return (
    <div
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 'calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + 16px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        alignItems: 'center',
        padding: '0 20px',
        zIndex: 300,
        pointerEvents: 'none',
        maxWidth: 'var(--maxw)',
        margin: '0 auto',
      }}
    >
      {items.map((it) => (
        <ToastRow key={it.id} item={it} />
      ))}
    </div>
  );
}
