import { type RefObject, useId, useRef } from 'react';
import type { WrittenLine } from '@/api/admin';
import { LITHUANIAN_LETTERS } from '@/engine/text';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Input';
import { Field } from '../Field';
import { Chips } from './Chips';

/** As the server has them. */
const MAX_LENGTH = 200;
const MOST_TEXTS = 20;

type Props = { line: WrittenLine; onChange: (line: WrittenLine) => void; isFixed: boolean };

/** Everything that an editor writes for a line. */
export function LineFields({ line, onChange, isFixed }: Props) {
  const id = useId();
  const lithuanian = useRef<HTMLInputElement>(null);
  const chips = { isFixed, maxLength: MAX_LENGTH, most: MOST_TEXTS };
  return (
    <>
      {(line.kind === 'word' || line.kind === 'phrase') && (
        <>
          <Field id={`${id}-lt`} label="Lithuanian">
            <Input
              ref={lithuanian}
              id={`${id}-lt`}
              lang="lt"
              autoComplete="off"
              maxLength={MAX_LENGTH}
              readOnly={isFixed}
              value={line.lt}
              onChange={({ target }) => onChange({ ...line, lt: target.value })}
            />
          </Field>
          {!isFixed && <Letters field={lithuanian} />}
        </>
      )}
      <Field id={`${id}-en`} label="English">
        <Input
          id={`${id}-en`}
          autoComplete="off"
          maxLength={MAX_LENGTH}
          readOnly={isFixed}
          value={line.en}
          onChange={({ target }) => onChange({ ...line, en: target.value })}
        />
      </Field>
      {line.kind === 'phrase' && (
        <>
          <Chips
            label="Other right answers"
            detail="Nobody has to type the full stop or capitals."
            items={line.alternatives}
            onChange={(alternatives) => onChange({ ...line, alternatives })}
            {...chips}
          />
          <Chips
            label="Wrong tiles"
            items={line.decoys}
            onChange={(decoys) => onChange({ ...line, decoys })}
            {...chips}
          />
        </>
      )}
    </>
  );
}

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
