import type { PreviewInList, WrittenLine } from '@/api/admin';
import { Card, CardTitle } from '@/ui/Card';
import { Badge } from '../CourseLines';
import { timeName } from '../line/frame';
import { nameOf } from '../line/places';
import { lithuanianOf, type WrittenTalk } from '../line/written';
import { capital, KINDS } from '../words';
import type { ReadLine } from './readList';

/** Short, because a phone has little room next to the text. */
const KIND: Record<string, string> = { ...KINDS, frame: KINDS.drill, number: 'Number' };

/** @param found By the number of the line in the text. */
type Props = { read: ReadLine[]; found: Map<number, PreviewInList | undefined> };

/** Every line of the list as it was understood, with what's wrong with it. */
export function ListRead({ read, found }: Props) {
  if (!read.length) return null;
  const places = [...new Set(read.map(({ place }) => nameOf(place)))];
  return (
    <Card className="gap-5">
      <CardTitle>What was read</CardTitle>
      {places.map((name) => (
        <section key={name} aria-label={name} className="flex flex-col">
          <h3 className="border-b-2 border-line pb-1.5 font-bold">{name}</h3>
          <ul className="flex flex-col">
            {read
              .filter(({ place }) => nameOf(place) === name)
              .map((one) => (
                <li key={one.number} className="border-b-2 border-line py-2.5 leading-snug last:border-0">
                  {one.line ? <Read line={one.line} found={found.get(one.number)} /> : <NotRead {...one} />}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </Card>
  );
}

function Read({ line, found }: { line: WrittenLine; found?: PreviewInList }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 wrap-anywhere">
        {line.kind === 'talk' ? (
          <ReadTalk talk={line} />
        ) : (
          <>
            <p lang="lt" className="font-semibold">
              {lithuanianOf(line)}
            </p>
            <p className="text-muted">{line.en}</p>
          </>
        )}
        {line.kind === 'number' && <p className="text-sm text-muted">Shows {line.shows}</p>}
        {line.kind === 'table' && <p className="text-sm text-muted">Time: {timeName(line.form)}</p>}
        {found?.problems.map(({ message }) => (
          <p key={message} className="text-sm font-semibold text-wrong-ink">
            {capital(message)}
          </p>
        ))}
      </div>
      {found?.isNew === false ? (
        <Badge look="grey">There already</Badge>
      ) : (
        <Badge look={found?.problems.length ? 'red' : 'blue'}>{KIND[line.kind]}</Badge>
      )}
    </div>
  );
}

const ReadTalk = ({ talk: { en, turns, questions } }: { talk: WrittenTalk }) => (
  <>
    <p className="font-semibold">{en}</p>
    {turns.map(({ who, lt }, at) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: two lines can be the same, and they don't change places.
      <p key={at} className="text-muted">
        {who}: <span lang="lt">{lt}</span>
      </p>
    ))}
    <p className="text-sm text-muted">
      {questions.length === 1 ? 'One question' : `${questions.length} questions`}
    </p>
  </>
);

const NotRead = ({ number, text, why }: ReadLine) => (
  <div className="wrap-anywhere">
    <p className="text-sm font-semibold text-wrong-ink">
      Line {number} can’t be read. {why}
    </p>
    <p lang="lt">{text}</p>
  </div>
);
