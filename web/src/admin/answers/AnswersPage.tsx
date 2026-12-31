import { Link } from '@tanstack/react-router';
import { type ReactNode, useRef, useState } from 'react';
import type { DecidedAnswer, WrongAnswer } from '@/api/admin';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Toggle } from '@/ui/Toggle';
import { AdminHeader } from '../AdminFrame';
import { Messages, Notice } from '../line/LineLayout';
import { useAdmin } from '../useAdmin';
import { whenWas } from '../words';
import { useAnswers } from './useAnswers';

type Part = 'to-decide' | 'accepted' | 'wrong';

const EMPTY: Record<Part, string> = {
  'to-decide': 'Nothing to look at. An answer comes here once three people gave it.',
  accepted: 'No answer was accepted yet.',
  wrong: 'Nothing here yet.',
};
const EXERCISES: Record<string, string> = { typing: 'Typing', sentence: 'Tiles' };

/** Answers that were marked as wrong although they may be right. */
export function AnswersPage() {
  const { me } = useAdmin();
  const { loaded, load, isBusy, problem, news, decide } = useAnswers();
  const [part, setPart] = useState<Part>('to-decide');
  const list = useRef<HTMLElement>(null);
  useTitle('Answers');
  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => void load()} />;

  const { toDecide, decided, editing } = loaded;
  const names: Record<Part, string> = {
    'to-decide': toDecide.length ? `To look at (${toDecide.length})` : 'To look at',
    ...{ accepted: 'Accepted', wrong: 'Wrong' },
  };
  const shown =
    part === 'to-decide' ? toDecide : decided.filter((one) => one.isAccepted === (part !== 'wrong'));
  const canDecide = me.rights.includes('decide-answers');
  const say = async (answer: WrongAnswer | DecidedAnswer, isAccepted: boolean) => {
    await decide(answer, isAccepted);
    // The button that was pressed is gone.
    list.current?.focus({ preventScroll: true });
  };
  return (
    <div className="flex flex-1 flex-col gap-5 px-5 pt-4 pb-10 lg:gap-6 lg:px-8 lg:pt-7.5">
      <AdminHeader
        title="Answers"
        detail="Marked wrong, but given by several people. Is one of them right?"
      />
      {editing === 'off' ? (
        <p className="rounded-2xl bg-sun px-4 py-3 leading-snug text-sun-ink">
          The course still comes from the files of the project, so nothing can be accepted here yet. You can
          say that an answer is wrong.
        </p>
      ) : (
        <Notice editing={editing} />
      )}
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Which answers</legend>
        {(Object.keys(names) as Part[]).map((one) => (
          <Toggle key={one} pressed={part === one} onClick={() => setPart(one)}>
            {names[one]}
          </Toggle>
        ))}
      </fieldset>
      <Messages problem={problem} news={news} />
      <section ref={list} tabIndex={-1} aria-label={names[part]} className="rounded-3xl">
        {shown.length ? (
          <Card className="py-1">
            <ul>
              {shown.map((answer) => (
                <Answer key={`${answer.line.id} ${answer.given}`} answer={answer}>
                  {canDecide && part === 'to-decide' && (
                    <Button
                      variant="secondary"
                      size="fit"
                      disabled={isBusy}
                      aria-label={`It’s wrong: ${answer.given}`}
                      onClick={() => say(answer, false)}
                    >
                      It’s wrong
                    </Button>
                  )}
                  {canDecide && part !== 'accepted' && editing !== 'off' && (
                    <Button
                      variant="secondary"
                      size="fit"
                      disabled={isBusy}
                      aria-label={`Accept it: ${answer.given}`}
                      onClick={() => say(answer, true)}
                    >
                      <Icon name="check" size={20} />
                      Accept it
                    </Button>
                  )}
                  {part === 'accepted' && (
                    <Button asChild variant="link" size="sm">
                      <Link
                        to="/admin/course/line/$lineId"
                        params={{ lineId: answer.line.id }}
                        aria-label={`Open the line: ${answer.line.en}`}
                      >
                        Open the line
                      </Link>
                    </Button>
                  )}
                </Answer>
              ))}
            </ul>
          </Card>
        ) : (
          <p>{EMPTY[part]}</p>
        )}
      </section>
      <p className="text-sm text-muted">
        An answer you accept goes into the draft. Learners get it with the next release.
      </p>
    </div>
  );
}

type AnswerProps = { answer: WrongAnswer | DecidedAnswer; children: ReactNode };

function Answer({ answer, children }: AnswerProps) {
  const { line, given } = answer;
  const isOpen = 'people' in answer;
  return (
    <li className="flex flex-wrap items-center gap-x-7 gap-y-4 border-b-2 border-line py-5 last:border-0">
      <div className="flex min-w-0 flex-[999_1_20rem] flex-col gap-2.5 wrap-anywhere">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 className="font-bold">{line.en}</h2>
          {isOpen && (
            <p className="text-sm text-muted">
              {answer.exercises.map((exercise) => EXERCISES[exercise] ?? exercise).join(', ')}
            </p>
          )}
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3.5 gap-y-1.5 text-lg leading-snug">
          <dt className="text-sm text-muted">They wrote</dt>
          <dd lang="lt" className="font-bold">
            {given}
          </dd>
          <dt className="text-sm text-muted">Right now</dt>
          <dd lang="lt">{line.lt}</dd>
        </dl>
        <p className="text-sm text-muted">
          Level {line.level}, <span lang="lt">{line.topic}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {isOpen ? (
          <p className="text-sm leading-tight text-muted max-lg:w-full lg:w-21">
            <b className="text-2xl text-ink lg:block">{answer.people}</b> people
          </p>
        ) : (
          <p className="text-sm text-muted">
            {answer.by ?? 'Someone who left'}, {whenWas(answer.at)}
          </p>
        )}
        {children}
      </div>
    </li>
  );
}
