import { useId } from 'react';
import type { Voice } from '@/api/admin';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { RadioCard } from '@/ui/RadioCard';
import { Toggle } from '@/ui/Toggle';
import { type HowMade, MAX_LENGTH, type NewWay, readsFor, VOICES, WAYS } from './order';
import { voiceName } from './words';

const GOOD_FOR: Record<NewWay, string> = {
  alone: 'Good for phrases',
  'words-before': 'Learners don’t hear those. Good for one word',
  sentence: 'Learners hear and see all of it',
};

type Props = {
  text: string;
  /** For a line of a talk, the voice is given, and learners may not hear more than the line. */
  inTalksBy: Voice | null;
  how: HowMade;
  onChange: (how: HowMade) => void;
  /** Why it can't be made like this. */
  problem: string | null;
};

/** How the next recording is made: the way, what the voice reads, and whose voice it is. */
export function HowFields({ text, inTalksBy, how, onChange, problem }: Props) {
  const id = useId();
  const ways = (Object.keys(GOOD_FOR) as NewWay[]).filter((way) => !inTalksBy || way !== 'sentence');
  return (
    <>
      <fieldset className="flex w-full flex-col gap-2">
        <legend className="sr-only">Way</legend>
        {ways.map((way) => (
          <RadioCard
            key={way}
            name={`${id}-way`}
            title={WAYS[way]}
            detail={GOOD_FOR[way]}
            checked={how.way === way}
            onChange={() => onChange({ ...how, way, reads: readsFor(way, text) })}
          />
        ))}
      </fieldset>
      <div className="flex w-full flex-col gap-1.5">
        <label htmlFor={`${id}-reads`} className="font-semibold">
          The voice reads
        </label>
        <Input
          id={`${id}-reads`}
          lang="lt"
          maxLength={MAX_LENGTH}
          value={how.reads}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={({ target }) => onChange({ ...how, reads: target.value })}
        />
      </div>
      {how.way === 'sentence' && (
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor={`${id}-meaning`} className="font-semibold">
            What it means in English
          </label>
          <Input
            id={`${id}-meaning`}
            maxLength={MAX_LENGTH}
            value={how.meaning}
            aria-describedby={problem ? `${id}-problem` : undefined}
            onChange={({ target }) => onChange({ ...how, meaning: target.value })}
          />
        </div>
      )}
      {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
      {inTalksBy ? (
        <p>
          <b>Voice: {voiceName(inTalksBy)}</b>
          <span className="block text-sm text-muted">Someone in a talk always has the same voice.</span>
        </p>
      ) : (
        <fieldset className="flex w-full flex-col gap-2">
          <legend className="mb-2 font-semibold">Voice</legend>
          <div className="flex flex-wrap gap-1.5">
            {VOICES.map((voice) => (
              <Toggle key={voice} pressed={how.voice === voice} onClick={() => onChange({ ...how, voice })}>
                {voiceName(voice)}
              </Toggle>
            ))}
          </div>
          <p className="text-sm text-muted">Rima and Žilvinas are native speakers.</p>
        </fieldset>
      )}
    </>
  );
}
