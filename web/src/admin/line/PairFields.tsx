import { useId } from 'react';
import type { WrittenLine } from '@/api/admin';
import { hasPicture } from '@/ui/Picture';
import { Select } from '@/ui/Select';
import { useCheck } from '../CheckData';
import { Field } from '../Field';

type Pair = Extract<WrittenLine, { kind: 'pair' }>;
type Props = { line: Pair; onChange: (line: Pair) => void; isFixed: boolean };

const byName = new Intl.Collator('lt');

/** The words that the two pictures come from. Only words with a picture are there. */
export function PairFields({ line, onChange, isFixed }: Props) {
  const id = useId();
  const words = useCheck()
    .lines.filter((each) => each.kind === 'word' && hasPicture(each.id))
    .sort((a, b) => byName.compare(a.lt, b.lt));
  const picture = (field: 'who' | 'whom', label: string) => (
    <Field id={`${id}-${field}`} label={label}>
      <Select
        id={`${id}-${field}`}
        disabled={isFixed}
        value={line[field]}
        onChange={({ target }) => onChange({ ...line, [field]: target.value })}
      >
        <option value="" disabled>
          Choose a word
        </option>
        {words.map((word) => (
          <option key={word.id} value={word.id}>
            {word.lt} ({word.en})
          </option>
        ))}
      </Select>
    </Field>
  );
  return (
    <>
      {picture('who', 'Who does it')}
      {picture('whom', 'Whom it’s done to')}
    </>
  );
}
