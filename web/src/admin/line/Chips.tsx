import { useId, useRef, useState } from 'react';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';

type Props = {
  label: string;
  detail?: string;
  items: string[];
  onChange: (items: string[]) => void;
  isFixed: boolean;
  /** As long and as many as the server takes. */
  maxLength: number;
  most: number;
};

/** A few Lithuanian texts, to take away or add to. */
export function Chips({ label, detail, items, onChange, isFixed, maxLength, most }: Props) {
  const id = useId();
  /** While someone types one more. It's in the list from the first letter, so it's kept like the other fields. */
  const [typing, setTyping] = useState<{ others: string[]; text: string } | null>(null);
  const add = useRef<HTMLButtonElement>(null);

  function type(others: string[], text: string) {
    const trimmed = text.trim();
    setTyping({ others, text });
    onChange(trimmed && !others.includes(trimmed) ? [...others, trimmed] : others);
  }
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" aria-describedby={detail && `${id}-detail`}>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {(typing?.others ?? items).map((item) => (
          <span
            key={item}
            className="flex min-h-11.5 max-w-full items-center rounded-xl border-2 border-line pl-3.5 leading-snug"
          >
            <span lang="lt" className="min-w-0 py-1 wrap-anywhere last:pr-3.5">
              {item}
            </span>
            {!isFixed && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setTyping(null);
                  onChange(items.filter((one) => one !== item));
                  add.current?.focus();
                }}
              >
                <span className="sr-only">
                  Take away <span lang="lt">{item}</span>
                </span>
                <Icon name="x" size={16} weight={3} />
              </Button>
            )}
          </span>
        ))}
        {typing && (
          <form
            className="min-w-40 flex-1"
            onSubmit={(event) => {
              event.preventDefault();
              setTyping(typing.text.trim() && items.length < most ? { others: items, text: '' } : null);
            }}
          >
            <Input
              autoFocus
              aria-label={`${label}: one more`}
              lang="lt"
              autoComplete="off"
              autoCapitalize="off"
              enterKeyHint="done"
              maxLength={maxLength}
              value={typing.text}
              onChange={({ target }) => type(typing.others, target.value)}
              onBlur={() => setTyping(null)}
            />
          </form>
        )}
        {!isFixed && !typing && items.length < most && (
          <Button
            ref={add}
            variant="link"
            size="sm"
            aria-label={`Add to ${label.toLowerCase()}`}
            onClick={() => type(items, '')}
          >
            <Icon name="plus" size={18} weight={3} />
            Add
          </Button>
        )}
      </div>
      {detail && (
        <p id={`${id}-detail`} className="text-sm text-muted">
          {detail}
        </p>
      )}
    </fieldset>
  );
}
