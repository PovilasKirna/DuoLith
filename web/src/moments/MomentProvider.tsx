import { useReducedMotion } from 'motion/react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { five } from './Five';
import { gold } from './Gold';
import { hard } from './Hard';
import { lost } from './Lost';
import { ends, STAGE, start, viewOf } from './moves';
import { section } from './Section';
import type { Scene } from './scene';
import { type Moment, MomentContext, type ShowMoment } from './useMoment';

const scenes: { [Kind in Moment['kind']]: Scene<Kind> } = {
  gold,
  hard,
  lost,
  five,
  section,
};
const sceneOf = (moment: Moment) => scenes[moment.kind] as Scene<Moment['kind']>;

type Shown = { id: number; moment: Moment; then: () => unknown };

/** Shows moments over the pages inside. See `useMoment`. */
export function MomentProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const show = useCallback<ShowMoment>(
    (moment, then) => setShown((before) => ({ id: (before?.id ?? 0) + 1, moment, then })),
    [],
  );
  return (
    <MomentContext value={show}>
      {children}
      <p aria-live="polite" className="sr-only">
        {shown && sceneOf(shown.moment).says(shown.moment)}
      </p>
      {shown && <Layer key={shown.id} {...shown} onEnd={() => setShown(null)} />}
    </MomentContext>
  );
}

function Layer({ moment, then, onEnd }: Shown & { onEnd: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const isStill = useReducedMotion() ?? false;
  const { Picture } = sceneOf(moment);

  /** Brings the next page, once. */
  const coming = useRef<Promise<unknown>>(null);
  const bring = () => {
    // A page that can't be loaded shows that itself, so the moment goes either way.
    coming.current ??= Promise.allSettled([flushSync(then)]);
    return coming.current;
  };
  const skip = () => {
    void bring();
    onEnd();
  };

  const begin = useEffectEvent(() => {
    const { length, leaves, moves, onLeave } = sceneOf(moment);
    const root = layer.current;
    // There are no animations in the tests of components.
    const canMove = !isStill && root && 'animate' in root;
    const running = canMove ? start(root, moves(viewOf(innerWidth, innerHeight), moment), length) : [];
    const ending = running.filter(ends);
    let isOver = false;
    let timer = setTimeout(async () => {
      for (const one of ending) {
        one.pause();
        one.currentTime = leaves;
      }
      await bring();
      if (isOver) return;
      if (canMove) onLeave?.(root);
      for (const one of ending) one.play();
      timer = setTimeout(onEnd, length - leaves);
    }, leaves);
    return () => {
      isOver = true;
      clearTimeout(timer);
      for (const one of running) one.cancel();
    };
  });
  // Before the first paint, which would show the still picture.
  useLayoutEffect(() => begin(), []);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The page behind it must not answer.
    event.stopPropagation();
    // Nor may a field in it take what is typed, or the focus move on. Other keys, such as F5, are the browser's.
    if (event.key.length === 1 || ['Enter', 'Escape', 'Tab', 'Backspace', 'Delete'].includes(event.key))
      event.preventDefault();
    if (!['Enter', ' ', 'Escape'].includes(event.key)) return;
    // The key that brought the moment can still be down.
    if (!event.repeat) skip();
  });
  // Back and forward leave for another page, so what would have come next doesn't.
  const onBack = useEffectEvent(onEnd);
  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    window.addEventListener('keydown', (event) => onKey(event), { capture: true, signal });
    // Pasting, and letters that need AltGr.
    window.addEventListener('beforeinput', (event) => event.preventDefault(), { capture: true, signal });
    window.addEventListener('popstate', () => onBack(), { signal });
    return () => listening.abort();
  }, []);

  return (
    <div
      ref={layer}
      aria-hidden="true"
      data-moment={moment.kind}
      onClick={skip}
      // A card that is open under it turns off everything else.
      className="pointer-events-auto fixed inset-0 z-50 cursor-pointer select-none overflow-hidden"
      style={{ '--u': `min(100vw / ${STAGE.width}, 100dvh / ${STAGE.height})` } as CSSProperties}
    >
      <Picture moment={moment} />
    </div>
  );
}
