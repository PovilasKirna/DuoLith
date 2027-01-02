import { type ReactNode, type Ref, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { Select } from '@/ui/Select';
import { Field } from '../Field';
import { VOICES } from '../order';
import { voiceName } from '../words';
import { Letters } from './Letters';
import {
  EMPTY_QUESTION,
  FEWEST_LINES,
  FEWEST_QUESTIONS,
  MOST_LINES,
  MOST_QUESTIONS,
  renamed,
  repliesIn,
  withOneMore,
  withoutLine,
} from './talk';
import { isReply, MAX_LENGTH, type WrittenQuestion, type WrittenTalk } from './written';

/** The native speakers. */
const TALK_VOICES = VOICES.slice(0, 2);

type Props = { line: WrittenTalk; onChange: (line: WrittenTalk) => void; isFixed: boolean };

/** Who talks, what they say, and the questions about it. */
export function TalkFields({ line, onChange, isFixed }: Props) {
  const firstLine = useRef<HTMLInputElement>(null);
  const firstReply = useRef<HTMLInputElement>(null);
  const firstAsked = line.questions.findIndex(isReply);
  const { turns, questions } = line;
  const changeTurn = (place: number, changed: Partial<(typeof turns)[number]>) =>
    onChange({ ...line, turns: changedAt(turns, place, changed) });
  const changeQuestion = (place: number, changed: Partial<WrittenQuestion>) =>
    onChange({ ...line, questions: changedAt(questions, place, changed) });
  const field = { isFixed };
  return (
    <>
      <Part name="Who talks">
        <div className="grid gap-3 sm:grid-cols-2">
          {line.people.map((_, place) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two can have the same name while someone types
            <PersonFields key={place} place={place} line={line} onChange={onChange} isFixed={isFixed} />
          ))}
        </div>
      </Part>
      <Part name="What they say">
        {turns.map((turn, place) => (
          <Box
            // biome-ignore lint/suspicious/noArrayIndexKey: two can be the same while someone types
            key={place}
            name={`Line ${place + 1}`}
            isOdd
            onRemove={
              !isFixed && turns.length > FEWEST_LINES ? () => onChange(withoutLine(line, place)) : undefined
            }
          >
            <Choose
              label="Who says it"
              {...field}
              value={turn.who}
              options={line.people.map(({ name }) => ({ value: name, name }))}
              onChange={(who) => changeTurn(place, { who })}
            />
            <Text
              label="Lithuanian"
              lang="lt"
              ref={place ? undefined : firstLine}
              {...field}
              value={turn.lt}
              onChange={(lt) => changeTurn(place, { lt })}
            />
            <Text label="English" {...field} value={turn.en} onChange={(en) => changeTurn(place, { en })} />
          </Box>
        ))}
        {!isFixed && turns.length < MOST_LINES && (
          <More onClick={() => onChange(withOneMore(line))}>Add a line</More>
        )}
        {!isFixed && <Letters field={firstLine} />}
      </Part>
      <Part name="Questions" detail="Learners get one of them each time. At least one asks for a line.">
        {questions.map((asked, place) => (
          <Box
            // biome-ignore lint/suspicious/noArrayIndexKey: two can be the same while someone types
            key={place}
            name={`Question ${place + 1}`}
            isOdd={!isReply(asked)}
            onRemove={
              !isFixed && questions.length > FEWEST_QUESTIONS
                ? () => onChange({ ...line, questions: questions.filter((_, at) => at !== place) })
                : undefined
            }
          >
            <QuestionFields
              asked={asked}
              talk={line}
              isFixed={isFixed}
              ref={place === firstAsked ? firstReply : undefined}
              onChange={(changed) => changeQuestion(place, changed)}
            />
          </Box>
        ))}
        {!isFixed && questions.length < MOST_QUESTIONS && (
          <More onClick={() => onChange({ ...line, questions: [...questions, EMPTY_QUESTION] })}>
            Add a question
          </More>
        )}
        {!isFixed && firstAsked >= 0 && <Letters field={firstReply} />}
      </Part>
    </>
  );
}

const changedAt = <Item,>(items: Item[], place: number, changed: Partial<Item>) =>
  items.map((item, at) => (at === place ? { ...item, ...changed } : item));

function PersonFields({ place, line, onChange, isFixed }: Props & { place: number }) {
  /** The lines belong to a name. So as long as both have the same one, it's only in the field. */
  const [taken, setTaken] = useState<string | null>(null);
  const person = line.people[place];
  if (!person) return null;
  const others = line.people.filter((_, at) => at !== place);
  const rename = (name: string) => {
    const isTaken = others.some((other) => other.name.trim() === name.trim());
    setTaken(isTaken ? name : null);
    if (!isTaken) onChange(renamed(line, place, name));
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="grid grid-cols-[1.2fr_1fr] gap-2">
        <Text
          label={place ? 'The second person' : 'The first person'}
          isFixed={isFixed}
          value={taken ?? person.name}
          onChange={rename}
        />
        <Choose
          label="Voice"
          isFixed={isFixed}
          value={person.voice}
          options={TALK_VOICES.map((voice) => ({ value: voice, name: voiceName(voice) }))}
          onChange={(voice) => onChange({ ...line, people: changedAt(line.people, place, { voice }) })}
        />
      </div>
      {taken !== null && (
        <Problem>Both can’t have the same name. It’s still {person.name || 'empty'}.</Problem>
      )}
    </div>
  );
}

type QuestionProps = {
  asked: WrittenQuestion;
  talk: WrittenTalk;
  isFixed: boolean;
  /** Of the first wrong answer. */
  ref?: Ref<HTMLInputElement>;
  onChange: (changed: Partial<WrittenQuestion>) => void;
};

function QuestionFields({ asked, talk, isFixed, ref, onChange }: QuestionProps) {
  const replies = repliesIn(talk);
  const field = { isFixed };
  return (
    <>
      <Choose
        label="It asks"
        {...field}
        value={isReply(asked) ? 'reply' : 'meaning'}
        options={[
          { value: 'meaning', name: 'About the talk, in English' },
          { value: 'reply', name: 'For a line that’s missing' },
        ]}
        // What was written stays in the other fields, for someone who goes back.
        onChange={(kind) => onChange({ replyTo: kind === 'reply' ? (replies[0]?.replyTo ?? 1) : null })}
      />
      {isReply(asked) ? (
        <Choose
          label="The missing line"
          {...field}
          value={String(asked.replyTo)}
          options={replies.map(({ replyTo, lt }) => ({
            value: String(replyTo),
            name: `Line ${replyTo + 1}${lt && `: ${lt}`}`,
          }))}
          onChange={(line) => onChange({ replyTo: Number(line) })}
        />
      ) : (
        <>
          <Text
            label="Question, in English"
            {...field}
            value={asked.question ?? ''}
            onChange={(question) => onChange({ question })}
          />
          <Text
            label="Right answer"
            {...field}
            value={asked.answer ?? ''}
            onChange={(answer) => onChange({ answer })}
          />
        </>
      )}
      {asked.wrong.map((wrong, place) => (
        <Text
          // biome-ignore lint/suspicious/noArrayIndexKey: two can be the same while someone types
          key={place}
          label={isReply(asked) ? `Wrong line ${place + 1}, in Lithuanian` : `Wrong answer ${place + 1}`}
          lang={isReply(asked) ? 'lt' : undefined}
          ref={place ? undefined : ref}
          {...field}
          value={wrong}
          onChange={(text) => onChange({ wrong: asked.wrong.map((one, at) => (at === place ? text : one)) })}
        />
      ))}
    </>
  );
}

const Part = ({ name, detail, children }: { name: string; detail?: string; children: ReactNode }) => (
  <section aria-label={name} className="flex min-w-0 flex-col gap-3">
    <div>
      <h2 className="font-bold">{name}</h2>
      {detail && <p className="text-sm text-muted">{detail}</p>}
    </div>
    {children}
  </section>
);

type BoxProps = {
  name: string;
  /** Then the first field has a row of its own. */
  isOdd?: boolean;
  onRemove?: () => void;
  children: ReactNode;
};

/** One line or one question, with its fields next to each other where they fit. */
const Box = ({ name, isOdd = false, onRemove, children }: BoxProps) => (
  <fieldset className="relative min-w-0 rounded-2xl border-2 border-line p-3.5 pt-2.5">
    <legend className="float-left mb-2 flex min-h-11 w-full items-center text-sm font-semibold text-muted">
      {name}
    </legend>
    {onRemove && (
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-2 right-2"
        aria-label={`Take away ${name.toLowerCase()}`}
        onClick={onRemove}
      >
        <Icon name="x" size={18} weight={3} />
      </Button>
    )}
    <div className={cn('clear-both grid gap-3 sm:grid-cols-2', isOdd && 'sm:*:first:col-span-2')}>
      {children}
    </div>
  </fieldset>
);

const More = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button variant="link" size="sm" className="-ml-2 self-start" onClick={onClick}>
    <Icon name="plus" size={18} weight={3} />
    {children}
  </Button>
);

type TextProps = {
  label: string;
  value: string;
  onChange: (text: string) => void;
  isFixed: boolean;
  lang?: 'lt';
  ref?: Ref<HTMLInputElement>;
};

function Text({ label, value, onChange, isFixed, lang, ref }: TextProps) {
  const id = useId();
  return (
    <Field id={id} label={label}>
      <Input
        ref={ref}
        id={id}
        lang={lang}
        autoComplete="off"
        maxLength={MAX_LENGTH}
        readOnly={isFixed}
        value={value}
        onChange={({ target }) => onChange(target.value)}
      />
    </Field>
  );
}

type ChooseProps = {
  label: string;
  value: string;
  options: { value: string; name: string }[];
  onChange: (value: string) => void;
  isFixed: boolean;
};

function Choose({ label, value, options, onChange, isFixed }: ChooseProps) {
  const id = useId();
  const isKnown = options.some((option) => option.value === value);
  return (
    <Field id={id} label={label}>
      <Select
        id={id}
        disabled={isFixed}
        value={isKnown ? value : ''}
        onChange={({ target }) => onChange(target.value)}
      >
        {!isKnown && (
          <option value="" disabled>
            Choose one
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}
