import { useSyncExternalStore } from 'react';

/** Phones, also held sideways: keep in sync with the breakpoint in styles-phone.css. */
const narrow = matchMedia('(max-width: 760px), (max-height: 500px) and (hover: none)');
const subscribe = (l: () => void) => {
  narrow.addEventListener('change', l);
  return () => narrow.removeEventListener('change', l);
};

export const isNarrow = () => narrow.matches;
export const useNarrow = () => useSyncExternalStore(subscribe, isNarrow);

/** A touch screen: nothing can be hovered, and focusing a field brings up the keyboard over half of the page. */
export const isTouch = () => matchMedia('(hover: none)').matches;

/**
 * The on-screen keyboard covers the bottom of the page without resizing it. While it is open, the
 * part of the page that is still visible is kept in --visible-top and --visible-height, and dialogs
 * fit into it (see styles-phone.css), so their buttons stay above the keyboard.
 */
export function trackKeyboard() {
  const view = window.visualViewport;
  if (!view || !isTouch()) return;
  const root = document.documentElement;
  const update = () => {
    // Zooming in shrinks the visible part too, but that is not the keyboard.
    const open = view.scale < 1.05 && root.clientHeight - view.height > 120;
    const opened = open && !root.hasAttribute('data-keyboard');
    root.toggleAttribute('data-keyboard', open);
    if (open) {
      root.style.setProperty('--visible-top', `${view.offsetTop}px`);
      root.style.setProperty('--visible-height', `${view.height}px`);
    } else {
      root.style.removeProperty('--visible-top');
      root.style.removeProperty('--visible-height');
    }
    // The dialog has just become shorter: the field being typed in may have ended up below its edge.
    if (opened) document.querySelector('.modal :focus, .popover :focus')?.scrollIntoView({ block: 'nearest' });
  };
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
}
