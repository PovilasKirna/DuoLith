import { useEffect, useEffectEvent } from 'react';

const inTextField = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
const inDialog = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest('[role=dialog]');

/** Calls `press` for keys that aren't meant for a text field's own use, a dialog or the browser. */
export function useLessonKeys(press: (event: KeyboardEvent, inField: boolean) => void) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (!inDialog(event.target)) press(event, inTextField(event.target));
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}

/** The key for each option: 1 to 9, then 0 for the tenth. */
export const keyFor = (index: number) => (index < 9 ? String(index + 1) : index === 9 ? '0' : null);

/** Picks an option by number. Uses the key's place, because the number row types letters on a Lithuanian keyboard. */
export function useNumberKeys<T>(options: T[], pick: (option: T) => void, active: boolean) {
  useLessonKeys((event, inField) => {
    if (!active || inField || event.repeat || event.shiftKey) return;
    const digit = /^Digit(\d)$/.exec(event.code)?.[1] ?? /^\d$/.exec(event.key)?.[0];
    if (!digit) return;
    const option = options[digit === '0' ? 9 : Number(digit) - 1];
    if (option === undefined) return;
    event.preventDefault();
    pick(option);
  });
}

/**
 * Enter presses a button that was reached with the keyboard. After a tap or click, focus is only left over on the
 * button, and on an option that is already picked there is nothing more to press, so there Enter checks the answer.
 */
export function hasOwnUseForEnter(element: Element | null): boolean {
  return (
    element instanceof HTMLButtonElement &&
    element.matches(':focus-visible') &&
    element.getAttribute('aria-pressed') !== 'true'
  );
}
