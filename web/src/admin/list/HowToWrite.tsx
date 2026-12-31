import { Card, CardTitle } from '@/ui/Card';
import { useDrillRules } from '../line/DrillFields';

const EXAMPLE = `Lesson 1
brolis = brother
  syllables: BRO-lis
Turiu {brolis:acc}. = I have a brother.
  rule: turėti

Practice 1
Mėgstu duoną. = I like bread.
  also: Aš mėgstu duoną.
  wrong tiles: pieną, sūris`;

/** The form of a list, for whoever writes it or asks an AI to. */
export function HowToWrite() {
  const rules = useDrillRules();
  return (
    <Card>
      <CardTitle>How to write it</CardTitle>
      <pre className="whitespace-pre-wrap rounded-2xl bg-soft p-4 text-sm leading-normal">{EXAMPLE}</pre>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-snug">
        <li>With a full stop, a question mark or an exclamation mark at its end, it’s a phrase.</li>
        <li>Without one, it’s a word.</li>
        <li>With curly brackets, it’s an ending drill, and needs a rule.</li>
        <li>Two columns from a spreadsheet work too.</li>
      </ul>
      {rules !== 'failed' && rules.length > 0 && (
        <p className="text-sm leading-snug text-muted">
          The rules: <span lang="lt">{rules.map(({ name }) => name).join(', ')}</span>.
        </p>
      )}
    </Card>
  );
}
