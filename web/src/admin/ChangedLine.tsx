import type { FieldChange } from '@/api/admin';
import { timeName } from './line/frame';

const NAMES: Record<FieldChange['field'], string> = {
  lithuanian: 'Lithuanian',
  english: 'English',
  syllables: 'Syllables',
  alternatives: 'Other right answers',
  decoys: 'Wrong tiles',
  rule: 'Rule',
  avoid: 'Endings to leave out',
  options: 'Choices',
  tip: 'Tip',
  form: 'Time',
  forms: 'Forms',
  who: 'Who does it',
  whom: 'Whom it’s done to',
  swapped: 'The other way round',
  shows: 'In digits',
  people: 'Who talks',
  turns: 'In English',
  questions: 'Questions',
  ready: 'Ready for the next release',
  name: 'Name',
  grammar: 'What it teaches',
  place: 'Place',
  lessons: 'Lessons',
};

const IN_LITHUANIAN: FieldChange['field'][] = [
  'lithuanian',
  'syllables',
  'alternatives',
  'decoys',
  'options',
  'forms',
  'name',
];

/** The time of a table is saved as a code. */
const readable = (field: FieldChange['field'], text: string) => (field === 'form' ? timeName(text) : text);

/** A line or a topic, and what someone changed in it: the old text crossed out above the new one. */
export function ChangedLine({ text, changes }: { text: string; changes: FieldChange[] }) {
  return (
    <>
      {!changes.some(({ field }) => field === 'lithuanian' || field === 'name') && (
        <span lang="lt">{text}</span>
      )}
      <Changes changes={changes} />
    </>
  );
}

export function Changes({ changes }: { changes: FieldChange[] }) {
  return changes.map(({ field, before, after }) => (
    <span
      key={field}
      lang={IN_LITHUANIAN.includes(field) ? 'lt' : undefined}
      className="block text-sm wrap-anywhere"
    >
      <span lang="en" className="block text-muted">
        {NAMES[field]}
      </span>
      {before && (
        <s className="block text-muted">
          <span lang="en" className="sr-only">
            Before:{' '}
          </span>
          {readable(field, before)}
        </s>
      )}
      {after ? readable(field, after) : <span lang="en">Nothing now</span>}
    </span>
  ));
}
