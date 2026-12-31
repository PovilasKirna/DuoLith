import { useId, useRef } from 'react';
import type { WrittenLine } from '@/api/admin';
import { normalise, wordsOf } from '@/engine/text';
import { Input } from '@/ui/Input';
import { Select } from '@/ui/Select';
import { Field } from '../Field';
import { Chips } from './Chips';
import { FrameFields, HandFields } from './DrillFields';
import { TIMES } from './frame';
import { Letters } from './Letters';
import { MAX_LENGTH, MOST_TEXTS } from './written';

type Props = { line: WrittenLine; onChange: (line: WrittenLine) => void; isFixed: boolean };

/** Everything that an editor writes for a line. */
export function LineFields({ line, onChange, isFixed }: Props) {
  const id = useId();
  const lithuanian = useRef<HTMLInputElement>(null);
  const chips = { isFixed, maxLength: MAX_LENGTH, most: MOST_TEXTS };
  return (
    <>
      {(line.kind === 'word' || line.kind === 'phrase' || line.kind === 'table') && (
        <>
          <Field
            id={`${id}-lt`}
            label={line.kind === 'table' ? 'The verb, as in a dictionary' : 'Lithuanian'}
          >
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
      {line.kind === 'frame' && <FrameFields line={line} onChange={onChange} isFixed={isFixed} />}
      {line.kind === 'drill' && <HandFields line={line} onChange={onChange} isFixed={isFixed} />}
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
      {line.kind === 'table' && (
        <Field id={`${id}-form`} label="Time">
          <Select
            id={`${id}-form`}
            disabled={isFixed}
            value={line.form}
            onChange={({ target }) => onChange({ ...line, form: target.value })}
          >
            {TIMES.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {line.kind === 'word' && (
        <Field id={`${id}-syllables`} label="Syllables, with the louder one in capitals">
          <Input
            id={`${id}-syllables`}
            lang="lt"
            autoComplete="off"
            placeholder="ka-VA"
            maxLength={MAX_LENGTH}
            readOnly={isFixed}
            value={line.syllables ?? ''}
            onChange={({ target }) => onChange({ ...line, syllables: target.value || null })}
          />
        </Field>
      )}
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
            detail={wastedTiles(line)}
            items={line.decoys}
            onChange={(decoys) => onChange({ ...line, decoys })}
            {...chips}
          />
        </>
      )}
    </>
  );
}

/** A tile that the sentence has itself isn't wrong, so learners never see it as one. */
function wastedTiles({ lt, decoys }: Extract<WrittenLine, { kind: 'phrase' }>) {
  const words = new Set(wordsOf(lt).map(normalise));
  const wasted = decoys.filter((tile) => words.has(normalise(tile)));
  if (!wasted.length) return undefined;
  const isOne = wasted.length === 1;
  return `${wasted.join(', ')} ${isOne ? 'is' : 'are'} in the sentence, so learners don’t get ${isOne ? 'it' : 'them'} as a wrong tile.`;
}
