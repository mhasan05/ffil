import { useSyncExternalStore } from 'react';
import type { CartItem } from './types';

const KEY = 'ffil-cart-v1';

function read(): CartItem[] {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(x) ? x : [];
  } catch { return []; }
}
let items = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
window.addEventListener('storage', e => { if (e.key === KEY) { items = read(); emit(); } });

export function setCart(next: CartItem[]) {
  items = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* keep the cart in memory */ }
  emit();
}
/** Order Now: puts this product in the order, keeping anything chosen earlier. */
export function orderNow(line: CartItem) {
  setCart([...items.filter(x => !(x.id === line.id && x.pack === line.pack)), line]);
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCart = () => useSyncExternalStore(subscribe, () => items);
