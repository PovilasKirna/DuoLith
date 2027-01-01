import { useEffect, useState } from 'react';

/** The part of the window above a phone's keyboard. `top` is how far the phone has pushed the page up to show a field. */
export type AboveKeyboard = { top: number; height: number };

/** Less than any keyboard, and more than the bars of a browser or the strip that an iPad shows with a real keyboard. */
const LOWEST_KEYBOARD = 150;

function measure(): AboveKeyboard | null {
  const view = window.visualViewport;
  // Someone who zooms in sees less of the page too. Then it stays as it is.
  if (!view || view.scale > 1.01) return null;
  const covered = document.documentElement.clientHeight - view.height;
  return covered > LOWEST_KEYBOARD ? { top: view.offsetTop, height: view.height } : null;
}

/**
 * What the keyboard of a phone leaves of the window, or null while it's closed. It lies over the page, so `dvh` and the
 * sizes in theme.css don't notice it.
 */
export function useAboveKeyboard(): AboveKeyboard | null {
  const [above, setAbove] = useState<AboveKeyboard | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () => setAbove(measure());
    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
    };
  }, []);
  return above;
}
