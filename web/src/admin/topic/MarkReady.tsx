import { useState } from 'react';
import { type AdminLine, type AdminTopic, markReady, PanelClosed } from '@/api/admin';
import { Button } from '@/ui/Button';
import { useCheck } from '../CheckData';
import type { Snapshot } from '../checkbook';
import { hasSilence } from '../entries';
import { Messages } from '../line/LineLayout';
import { useAdmin } from '../useAdmin';
import { useNews } from '../useNews';
import { capital } from '../words';
import { heldIn, inWords } from './plan';

const FAILED = 'That didn’t work. Try again.';
const CHANGED = 'The course has changed in the meantime. This is how it is now.';

/** Takes every line of a topic that someone has marked as right, so nobody has to open them one by one. */
export function MarkReady({ topic, lines }: { topic: AdminTopic; lines: AdminLine[] }) {
  const { said, reload, editing } = useCheck();
  const { read: readNews } = useNews();
  const { close } = useAdmin();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [news, setNews] = useState<string>();
  const held = heldIn(topic, lines);
  const { ready, stays } = sorted(held, said);
  const silent = ready.filter(hasSilence).length;

  async function mark() {
    setBusy(true);
    setProblem(null);
    setNews(undefined);
    try {
      const number = await markReady(topic.id, ready);
      if (typeof number === 'number') setNews(newsOf(number, ready.length - number));
      else setProblem(CHANGED);
      // The menu counts them too. When only this fails, they're still saved.
      await Promise.all([reload().catch(() => {}), readNews()]);
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(FAILED);
    } finally {
      setBusy(false);
    }
  }

  const messages = <Messages problem={problem} news={news} />;
  if (!held.length) return messages;
  return (
    <section
      aria-label="Not ready yet"
      className="flex items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-soft px-4 py-3.5 max-lg:flex-col max-lg:items-stretch"
    >
      <div className="flex min-w-0 flex-col gap-1 leading-snug">
        <p className="font-bold">
          {held.length === 1 ? 'One line isn’t ready yet' : `${held.length} lines aren’t ready yet`}
        </p>
        {stays.length > 0 && (
          <p className="text-sm text-muted">
            {ready.length ? 'What stays' : 'Someone has to look first'}: {inWords(stays)}.
          </p>
        )}
        {silent > 0 && (
          <p className="text-sm text-muted">
            {capital(counted(silent, 'has', 'have'))} no sound yet. {silent === 1 ? 'It' : 'They'} can still
            go out.
          </p>
        )}
        {messages}
      </div>
      {ready.length > 0 && (
        <Button
          variant="secondary"
          size="side"
          className="flex-none"
          disabled={isBusy || editing === 'off'}
          onClick={mark}
        >
          Mark {ready.length} as ready
        </Button>
      )}
    </section>
  );
}

/** What the server takes too, and why the others stay. */
function sorted(held: AdminLine[], { stateOfLine }: Snapshot) {
  const withProblem = held.filter(({ problems }) => problems.length);
  const others = held.filter((line) => !withProblem.includes(line));
  const wrong = others.filter((line) => stateOfLine(line).text?.isRight === false);
  const ready = others.filter((line) => stateOfLine(line).text?.isRight);
  const unchecked = others.length - wrong.length - ready.length;
  const stays = [
    unchecked && `${counted(unchecked, 'isn’t', 'aren’t')} checked`,
    wrong.length && `${counted(wrong.length, 'is', 'are')} marked as wrong`,
    withProblem.length && `${counted(withProblem.length, 'has', 'have')} a problem`,
  ].filter((part) => typeof part === 'string');
  return { ready, stays };
}

const counted = (number: number, one: string, many: string) =>
  number === 1 ? `one ${one}` : `${number} ${many}`;

function newsOf(number: number, rest: number) {
  const isReady = `${capital(counted(number, 'line is', 'lines are'))} ready.`;
  if (!rest) return isReady;
  const others = `${capital(counted(rest, 'line has', 'lines have'))} changed since, and ${rest === 1 ? 'stays' : 'stay'}.`;
  return number ? `${isReady} ${others}` : others;
}
