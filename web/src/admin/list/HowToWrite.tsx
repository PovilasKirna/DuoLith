import { Card, CardTitle } from '@/ui/Card';
import { useDrillRules } from '../line/DrillFields';

const EXAMPLE = `Lesson 1
brolis = brother
  syllables: BRO-lis
Turiu {brolis:acc}. = I have a brother.
  rule: turėti
gerti = to drink
  time: present
[Šunį] mato katė. = The cat [sees] the dog.
  who: katė
  whom: šuo
Pusė keturių. = Half past three.
  shows: 3:30

Practice 1
Mėgstu duoną. = I like bread.
  also: Aš mėgstu duoną.
  wrong tiles: pieną, sūris
Talk: At the café
  person: The waiter, zilvinas
  person: Ona, rima
  The waiter: Ko norėtumėte? = What would you like?
  Ona: Norėčiau arbatos. = I’d like some tea.
  question: What does Ona want? = Tea
  wrong: Coffee
  wrong: Milk
  reply to: 1
  wrong: Štai jūsų sąskaita.
  wrong: Ko norėtumėte?`;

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
        <li>
          With square brackets, it’s who and whom. Both words need a picture, and have to be in the course.
        </li>
        <li>With a time under it, it’s the table of a verb.</li>
        <li>With digits after “shows”, it’s a price, a time or a number.</li>
        <li>
          A talk only goes into Practice. It has two people, two to four lines, and two or three questions.
          “reply to” has the number of the line before the one that’s missing. Leave an empty line after a
          talk.
        </li>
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
