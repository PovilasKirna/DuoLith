import { type ReactNode, useState } from 'react';
import { useCourse } from '@/app/services';
import { cn } from '@/lib/cn';
import { Form, Line, Spoken } from '@/pages/WordParts';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { GuidePage, GuideRow, GuideSection } from './GuidePage';
import { endingAfter, inWords, ONES, TEENS, TENS } from './numbers';

const MOST = 100;

const euros = {
  one: { ending: 'as', why: 'It ends in one, so euras stays as it is.' },
  few: { ending: 'ai', why: 'It ends in two to nine, so euras becomes eurai.' },
  lots: { ending: 'ų', why: 'Ten to twenty, and round tens: euras becomes eurų.' },
};

export function NumbersGuide() {
  const course = useCourse();
  return (
    <GuidePage
      path="/guides/numbers"
      title="Lithuanian numbers"
      intro="Learn ten words, and you can build most of the others. The number also decides which ending the next word gets."
      start={{ title: 'Use them in a sentence', text: 'The lessons bring numbers with things to count.' }}
    >
      <CountEuros />
      <GuideSection title="What comes after a number">
        <ul>
          <GuideRow title="1, 21, 31, 41" about="It ends in one, so the word stays as it is.">
            <Spoken item={course.item('7d-klaseje-yra-dvidesimt-vienas')}>
              Klasėje yra dvidešimt vienas <Form stem="mokin" ending="ys" />.
            </Spoken>
          </GuideRow>
          <GuideRow title="2 to 9, 22 to 29" about="The word for many of them.">
            <Line item={course.item('2d-trys-eurai')} forms={[]} />
          </GuideRow>
          <GuideRow title="10 to 20, 30, 40" about="The genitive plural, as after “a lot of”.">
            <Line item={course.item('2d-desimt-euru')} forms={[]} />
          </GuideRow>
        </ul>
      </GuideSection>
      <GuideSection title="One to ten">
        <NumberTable
          columns={[
            <>
              With <span lang="lt">euras</span>
            </>,
            <>
              With <span lang="lt">diena</span>
            </>,
          ]}
          rows={ONES.map(({ withHe, withShe }, at) => ({ number: at + 1, words: [withHe, withShe] }))}
        />
        <p className="mt-3.5 text-muted">
          Up to nine, the number goes with the word it counts: <span lang="lt">du eurai</span>, but{' '}
          <span lang="lt">dvi dienos</span>. Three is the same for both.
        </p>
      </GuideSection>
      <div className="grid gap-x-8 gap-y-10 md:grid-cols-2">
        <GuideSection title="Eleven to nineteen">
          <NumberTable
            columns={[
              <>
                All end in <span lang="lt">-lika</span>
              </>,
            ]}
            rows={TEENS.map((word, at) => ({ number: at + 11, words: [word] }))}
          />
        </GuideSection>
        <GuideSection title="The tens">
          <NumberTable
            columns={[
              <>
                Almost all end in <span lang="lt">-dešimt</span>
              </>,
            ]}
            rows={TENS.map((word, at) => ({ number: (at + 2) * 10, words: [word] }))}
          />
          <p className="mt-3.5 text-muted">
            Between the tens, say one after the other: <span lang="lt">dvidešimt penki</span>, twenty-five.
          </p>
        </GuideSection>
      </div>
    </GuidePage>
  );
}

function CountEuros() {
  const [number, setNumber] = useState(1);
  const { ending, why } = euros[endingAfter(number)];
  return (
    <section
      aria-labelledby="count"
      className="rounded-3xl border-2 border-line px-[min(22px,5vw)] pt-6 pb-7 text-center"
    >
      <h2 id="count" className="text-2xl leading-tight font-bold">
        Count the euros
      </h2>
      <div className="mt-4 flex items-center justify-center gap-[min(24px,2.5vw)]">
        <Button
          variant="secondary"
          size="icon-lg"
          disabled={number === 1}
          onClick={() => setNumber(number - 1)}
        >
          <span className="sr-only">One less</span>
          <Icon name="minus" size={24} weight={3} />
        </Button>
        <b className="min-w-[2.6em] text-[clamp(2.5rem,13vw,3.75rem)] leading-none font-extrabold whitespace-nowrap text-(--level-ink)">
          {number} €
        </b>
        <Button
          variant="secondary"
          size="icon-lg"
          disabled={number === MOST}
          onClick={() => setNumber(number + 1)}
        >
          <span className="sr-only">One more</span>
          <Icon name="plus" size={24} weight={3} />
        </Button>
      </div>
      <div role="status">
        <p lang="lt" className="mt-5 text-2xl leading-snug font-semibold">
          {inWords(number)} <Form stem="eur" ending={ending} />
        </p>
        <p className="mt-2 text-muted">{why}</p>
      </div>
    </section>
  );
}

type Row = { number: number; words: { start: string; end: string }[] };

function NumberTable({ columns, rows }: { columns: ReactNode[]; rows: Row[] }) {
  const heading = 'bg-soft px-3 py-[11px] text-left text-sm font-bold text-muted max-[359px]:px-2';
  const cell = 'border-t-2 border-line px-3 py-[11px] text-left max-[359px]:px-2';
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-line">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(heading, 'w-1/5')}>
              <span className="sr-only">Number</span>
            </th>
            {columns.map((column, at) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the columns never change
              <th key={at} scope="col" className={heading}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ number, words }) => (
            <tr key={number}>
              <th scope="row" className={cn(cell, 'font-bold text-(--level-ink)')}>
                {number}
              </th>
              {words.map(({ start, end }, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the columns never change
                <td key={at} lang="lt" className={cn(cell, 'font-medium')}>
                  <Form stem={start} ending={end} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
