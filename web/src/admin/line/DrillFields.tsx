import { useEffect, useId, useRef, useState } from 'react';
import { type DrillRule, PanelClosed, readDrillRules, type WrittenLine } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Select } from '@/ui/Select';
import { Field } from '../Field';
import { useAdmin } from '../useAdmin';
import {
  FORMS,
  type Frame,
  fits,
  formFor,
  needsNoun,
  readFrame,
  startsSentence,
  withoutMarks,
  writeFrame,
} from './frame';
import { Letters } from './Letters';
import { MAX_LENGTH, MOST_TEXTS } from './written';

type Of<Kind> = Extract<WrittenLine, { kind: Kind }>;
type Props<Kind> = { line: Of<Kind>; onChange: (line: Of<Kind>) => void; isFixed: boolean };

/** They change with a deployment, so once is enough. */
function useDrillRules() {
  const { close } = useAdmin();
  const [rules, setRules] = useState<DrillRule[] | 'failed'>([]);
  useEffect(() => {
    readDrillRules().then(setRules, (error) => {
      if (error instanceof PanelClosed) close(error.why);
      else setRules('failed');
    });
  }, [close]);
  return rules;
}

/** A drill whose choices and tip come from the grammar rules. */
export function FrameFields({ line, onChange, isFixed }: Props<'frame'>) {
  const id = useId();
  const word = useRef<HTMLInputElement>(null);
  const rules = useDrillRules();
  // Spaces at the ends stay while someone types. The frame has them where they belong.
  const [typed, setTyped] = useState(() => readFrame(line.frame));
  const frame = typed && writeFrame(typed) === line.frame ? typed : readFrame(line.frame);
  if (!frame)
    return (
      <Field id={`${id}-frame`} label="The sentence with its gap, such as: Kavos be {cukrus:gen}.">
        <Input
          id={`${id}-frame`}
          lang="lt"
          autoComplete="off"
          maxLength={MAX_LENGTH}
          readOnly={isFixed}
          value={line.frame}
          onChange={({ target }) => onChange({ ...line, frame: target.value })}
        />
      </Field>
    );

  function change(changed: Partial<Frame>, rule = line.rule) {
    if (!frame) return;
    const next = { ...frame, ...changed };
    setTyped(next);
    onChange({ ...line, rule, frame: writeFrame(next) });
  }
  const text = (name: 'before' | 'word' | 'after' | 'noun', label: string) => (
    <Field id={`${id}-${name}`} label={label}>
      <Input
        id={`${id}-${name}`}
        ref={name === 'word' ? word : undefined}
        lang="lt"
        autoComplete="off"
        autoCapitalize="off"
        maxLength={MAX_LENGTH / 2}
        readOnly={isFixed}
        value={frame[name]}
        onChange={({ target }) => {
          const value = withoutMarks(target.value);
          change({ [name]: value, ...(name === 'before' && { isCapital: startsSentence(value) }) });
        }}
      />
    </Field>
  );
  const known = rules === 'failed' ? [] : rules;
  const fitting = known.filter((rule) => fits(rule, frame.form));
  const others = known.filter((rule) => !fits(rule, frame.form));
  const isForm = FORMS.some(({ forms }) => forms.some(({ code }) => code === frame.form));
  return (
    <>
      <div className="grid gap-4.5 sm:grid-cols-[1.3fr_1fr_0.8fr] sm:gap-3">
        {text('before', 'Before the gap')}
        {text('word', 'The word')}
        {text('after', 'After it')}
      </div>
      {!isFixed && <Letters field={word} />}
      {(needsNoun(line.rule, frame.form) || !!frame.noun) && text('noun', 'The noun that it belongs to')}
      <div className="grid gap-4.5 sm:grid-cols-2 sm:gap-3">
        <Field id={`${id}-form`} label="Form">
          <Select
            id={`${id}-form`}
            disabled={isFixed}
            value={frame.form}
            onChange={({ target }) => change({ form: target.value })}
          >
            {!isForm && <option value={frame.form}>{frame.form || 'Choose one'}</option>}
            {FORMS.map(({ name, forms }) => (
              <optgroup key={name} label={name}>
                {forms.map((form) => (
                  <option key={form.code} value={form.code}>
                    {form.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-rule`} label="Rule">
          <Select
            id={`${id}-rule`}
            disabled={isFixed}
            value={line.rule}
            onChange={({ target }) => {
              const rule = known.find(({ name }) => name === target.value);
              change({ form: rule ? formFor(rule, frame.form) : frame.form }, target.value);
            }}
          >
            {!known.some(({ name }) => name === line.rule) && (
              <option value={line.rule}>{line.rule || 'Choose one'}</option>
            )}
            <Rules name="With this form" rules={fitting} />
            <Rules name="With another form" rules={others} />
          </Select>
        </Field>
      </div>
      {rules === 'failed' && (
        <p className="text-sm text-muted">The other rules didn’t load. Open the page again to choose one.</p>
      )}
    </>
  );
}

function Rules({ name, rules }: { name: string; rules: DrillRule[] }) {
  if (!rules.length) return null;
  return (
    <optgroup label={name}>
      {rules.map((rule) => (
        <option key={rule.name} value={rule.name}>
          {rule.name}: {rule.reason}
        </option>
      ))}
    </optgroup>
  );
}

/** A drill whose choices and tip someone has written, such as one about a letter. */
export function HandFields({ line, onChange, isFixed }: Props<'drill'>) {
  const id = useId();
  const sentence = useRef<HTMLInputElement>(null);
  const { options } = line;
  const change = (place: number, changed: Partial<(typeof options)[number]>) =>
    onChange({
      ...line,
      options: options.map((option, at) => (at === place ? { ...option, ...changed } : option)),
    });
  return (
    <>
      <Field id={`${id}-lt`} label="Lithuanian, with the answer in square brackets">
        <Input
          ref={sentence}
          id={`${id}-lt`}
          lang="lt"
          autoComplete="off"
          maxLength={MAX_LENGTH}
          readOnly={isFixed}
          value={line.lt}
          onChange={({ target }) => onChange({ ...line, lt: target.value })}
        />
      </Field>
      {!isFixed && <Letters field={sentence} />}
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1.5 text-sm font-semibold">Choices, and what each of them is</legend>
        {options.map((option, place) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two can be the same while someone types
          <div key={place} className="flex items-center gap-2">
            <div className="w-28 flex-none">
              <Input
                aria-label={`Choice ${place + 1}`}
                lang="lt"
                autoComplete="off"
                autoCapitalize="off"
                maxLength={MAX_LENGTH}
                readOnly={isFixed}
                value={option.text}
                onChange={({ target }) => change(place, { text: target.value })}
              />
            </div>
            <Input
              aria-label={`What choice ${place + 1} is`}
              placeholder="Nothing"
              autoComplete="off"
              maxLength={MAX_LENGTH}
              readOnly={isFixed}
              value={option.name ?? ''}
              onChange={({ target }) => change(place, { name: target.value || null })}
            />
            {!isFixed && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Take away choice ${place + 1}`}
                onClick={() => onChange({ ...line, options: options.filter((_, at) => at !== place) })}
              >
                <Icon name="x" size={16} weight={3} />
              </Button>
            )}
          </div>
        ))}
        {!isFixed && options.length < MOST_TEXTS && (
          <div className="flex">
            <Button
              variant="link"
              size="sm"
              onClick={() => onChange({ ...line, options: [...options, { text: '', name: null }] })}
            >
              <Icon name="plus" size={18} weight={3} />
              Add a choice
            </Button>
          </div>
        )}
      </fieldset>
      <Field id={`${id}-tip`} label="Tip">
        <Input
          id={`${id}-tip`}
          autoComplete="off"
          maxLength={MAX_LENGTH}
          readOnly={isFixed}
          value={line.tip}
          onChange={({ target }) => onChange({ ...line, tip: target.value })}
        />
      </Field>
    </>
  );
}
