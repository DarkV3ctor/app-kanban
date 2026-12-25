import { useEffect, useRef, useSyncExternalStore } from 'react';

/*
 * What is open on top of the page — dialogs, menus, the board menu on phones — innermost last.
 * Escape and the Back button close the innermost one, not everything at once.
 */

interface Layer {
  close: () => void;
}

const layers: Layer[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Closes the innermost layer (a dialog may first ask about unsaved text). False when nothing is open. */
export function closeTopLayer(): boolean {
  const top = layers[layers.length - 1];
  top?.close();
  return !!top;
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeTopLayer();
});

/** Lets Escape and Back call `close` while this layer is the innermost one. */
export function useLayer(close: () => void, open = true) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const layer = { close: () => latest.current() };
    layers.push(layer);
    changed();
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      changed();
    };
  }, [open]);
}

export function useHasLayers(): boolean {
  return useSyncExternalStore(subscribe, () => layers.length > 0);
}
