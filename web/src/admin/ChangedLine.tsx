import type { FieldChange } from '@/api/admin';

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
  ready: 'Ready for the next release',
};

const IN_LITHUANIAN: FieldChange['field'][] = [
  'lithuanian',
  'syllables',
  'alternatives',
  'decoys',
  'options',
];

/** A line, and what someone changed in it: the old text crossed out above the new one. */
export function ChangedLine({ text, changes }: { text: string; changes: FieldChange[] }) {
  return (
    <>
      {!changes.some(({ field }) => field === 'lithuanian') && <span lang="lt">{text}</span>}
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
          {before}
        </s>
      )}
      {after ?? <span lang="en">Nothing now</span>}
    </span>
  ));
}
