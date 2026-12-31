import type { RefObject } from 'react';
import { LITHUANIAN_LETTERS } from '@/engine/text';
import { Button } from '@/ui/Button';

/** Puts a letter where the cursor is, in any Lithuanian field, or else in this one. */
export function Letters({ field }: { field: RefObject<HTMLInputElement | null> }) {
  function insert(letter: string) {
    const current = document.activeElement;
    const input = current instanceof HTMLInputElement && current.lang === 'lt' ? current : field.current;
    if (!input) return;
    const end = input.value.length;
    input.setRangeText(letter, input.selectionStart ?? end, input.selectionEnd ?? end, 'end');
    input.focus({ preventScroll: true });
    // As if it was typed, so that whatever listens to the field hears it.
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return (
    <fieldset aria-label="Lithuanian letters" className="flex min-w-0 flex-wrap gap-2">
      {LITHUANIAN_LETTERS.map((letter) => (
        <Button
          key={letter}
          variant="outline"
          size="icon"
          lang="lt"
          // Keeps the field focused, so that a phone's keyboard doesn't close and open again.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert(letter)}
        >
          {letter}
        </Button>
      ))}
    </fieldset>
  );
}
