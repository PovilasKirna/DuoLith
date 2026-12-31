import { useId, useRef } from 'react';
import type { AdminTopic, TopicPlan } from '@/api/admin';
import { Input } from '@/ui/Input';
import { Select } from '@/ui/Select';
import { Field } from '../Field';
import { Letters } from '../line/Letters';
import { MAX_LENGTH, MOST_LESSONS, othersIn } from './plan';

const NUMBERS = Array.from({ length: MOST_LESSONS }, (_, place) => place + 1);

type Props = {
  /** Null for a new one. */
  topic: AdminTopic | null;
  topics: AdminTopic[];
  plan: TopicPlan;
  onChange: (plan: TopicPlan) => void;
  isFixed: boolean;
};

/** Everything that an editor decides about a topic. */
export function TopicFields({ topic, topics, plan, onChange, isFixed }: Props) {
  const id = useId();
  const name = useRef<HTMLInputElement>(null);
  const isLive = topic?.state === 'live';
  const levels = [...new Set(topics.map(({ level }) => level))];
  const others = othersIn(topics, plan.level, topic?.id);
  // One that is only planned has no lessons yet.
  const lessons = [...new Set([topic?.lessons.length ?? 1, ...NUMBERS])].sort((one, other) => one - other);
  const text = { autoComplete: 'off', maxLength: MAX_LENGTH, readOnly: isFixed };
  return (
    <>
      <Field id={`${id}-name`} label="Name in Lithuanian">
        <Input
          ref={name}
          id={`${id}-name`}
          lang="lt"
          value={plan.name}
          onChange={({ target }) => onChange({ ...plan, name: target.value })}
          {...text}
        />
      </Field>
      {!isFixed && <Letters field={name} />}
      <Field id={`${id}-translation`} label="English">
        <Input
          id={`${id}-translation`}
          value={plan.translation}
          onChange={({ target }) => onChange({ ...plan, translation: target.value })}
          {...text}
        />
      </Field>
      <Field id={`${id}-grammar`} label="The grammar it teaches, if any">
        <Input
          id={`${id}-grammar`}
          value={plan.grammar}
          onChange={({ target }) => onChange({ ...plan, grammar: target.value })}
          {...text}
        />
      </Field>
      {isLive ? (
        <p className="text-muted">
          Learners have this topic, so its place and its number of lessons can’t change any more.
        </p>
      ) : (
        <>
          <div className="grid gap-4.5 lg:grid-cols-2">
            <Field id={`${id}-level`} label="Level">
              <Select
                id={`${id}-level`}
                disabled={isFixed}
                value={plan.level}
                onChange={({ target }) => {
                  const level = Number(target.value);
                  onChange({ ...plan, level, after: othersIn(topics, level, topic?.id).at(-1)?.id ?? null });
                }}
              >
                {levels.map((level) => (
                  <option key={level}>{level}</option>
                ))}
              </Select>
            </Field>
            <Field id={`${id}-lessons`} label="Lessons">
              <Select
                id={`${id}-lessons`}
                disabled={isFixed}
                value={plan.lessons}
                onChange={({ target }) => onChange({ ...plan, lessons: Number(target.value) })}
              >
                {lessons.map((number) => (
                  <option key={number}>{number}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id={`${id}-after`} label="Comes after">
            <Select
              id={`${id}-after`}
              disabled={isFixed}
              value={plan.after ?? ''}
              onChange={({ target }) => onChange({ ...plan, after: target.value || null })}
            >
              <option value="">Nothing, it’s the first one of its level</option>
              {others.map((other) => (
                <option key={other.id} value={other.id} lang="lt">
                  {other.name}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
    </>
  );
}
