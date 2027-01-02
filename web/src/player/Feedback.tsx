import type { ReactNode } from 'react';
import { useCourse, useSound } from '@/app/services';
import { plain } from '@/engine/text';
import { Speaker } from '@/exercises/Speaker';
import type { Speech } from '@/exercises/speech';
import { cn } from '@/lib/cn';
import type { Item, Step, Talk, Verdict } from '@/types';
import { Icon, type IconName } from '@/ui/Icon';

const praises = ['Puiku!', 'Teisingai!', 'Šaunu!'];

type Props = {
  step: Step;
  verdict: Verdict;
  /** The step will be asked again at the end. */
  comesBack: boolean;
  /** It was the first mistake of a lesson for gold. */
  goldIsGone?: boolean;
  /** Any number that changes from step to step, to vary the praise. */
  praise: number;
  speech: Speech;
};

/** What the learner reads after checking: right or wrong, the answer, and one sentence of help. */
export function AnswerFeedback({ step, verdict, comesBack, goldIsGone, praise, speech }: Props) {
  const course = useCourse();
  const sound = useSound();
  const item = step.type === 'match' ? null : course.item(step.itemId);
  const canHear = !!item && sound.canHear(item.id);
  const more = canHear ? sound.saysMore(item.id) : null;
  const refused = speech.state === 'refused';
  return (
    <Bar
      icon={verdict.ok ? 'check' : 'x'}
      className={verdict.ok ? 'text-right-ink' : 'text-wrong-ink'}
      mark={verdict.ok ? 'bg-meadow text-white' : 'bg-brick text-white'}
      title={verdict.ok ? <span lang="lt">{praises[praise % praises.length]}</span> : 'Not quite'}
      aside={
        canHear &&
        (step.type === 'ending' || refused) && <Speaker itemId={item.id} speech={speech} size="medium" />
      }
    >
      {item ? <Answer step={step} item={item} verdict={verdict} /> : <PairsFound step={step} />}
      {verdict.note && <> {verdict.note}</>}
      {verdict.noteLt && (
        <>
          {' '}
          <span lang="lt">{verdict.noteLt}</span>
        </>
      )}
      {more && (
        <>
          {' '}
          You hear “<span lang="lt">{more.says}</span>” ({more.meaning}).
        </>
      )}
      {comesBack && <> You’ll see it again at the end.</>}
      {goldIsGone && <p>Gold is gone this time. The lesson goes on.</p>}
      {refused && <p>Tap the speaker to listen.</p>}
    </Bar>
  );
}

export function PausedFeedback() {
  return (
    <Bar icon="vol" className="text-sun-ink" title="No listening for an hour">
      You’ll get reading and writing instead.
    </Bar>
  );
}

function Bar({
  icon,
  className,
  mark = 'bg-panel',
  title,
  aside,
  children,
}: {
  icon: IconName;
  className: string;
  /** The colours of the icon and the circle around it. */
  mark?: string;
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start gap-3 pb-3.5 md:flex-nowrap md:items-center md:gap-4.5 md:pb-0',
        className,
      )}
    >
      <span className={cn('hidden size-[76px] shrink-0 place-items-center rounded-full md:grid', mark)}>
        <Icon name={icon} size={40} weight={3.4} />
      </span>
      <div className="min-w-0 grow basis-40 text-base leading-snug wrap-break-word md:text-lg">
        <p className="text-xl font-bold">{title}</p>
        {children}
      </div>
      {aside}
    </div>
  );
}

const numbers = ['no', 'one', 'two', 'three', 'four', 'five'];
function PairsFound({ step }: { step: Step }) {
  const count = step.type === 'match' ? step.itemIds.length : 0;
  return <>All {numbers[count] ?? count} pairs found.</>;
}

/** The line with what it means, or the answer about the talk. */
function TalkAnswer({ step, talk, isRight }: { step: Step; talk: Talk; isRight: boolean }) {
  const asked = 'question' in step ? talk.questions[step.question] : undefined;
  if (!asked) return null;
  const line = asked.replyTo === null ? undefined : talk.turns[asked.replyTo];
  if (!isRight)
    return (
      <>
        It’s <b lang={line && 'lt'}>{closed(asked.answer)}</b>
      </>
    );
  if (!line) return <>{closed(asked.answer)}</>;
  return (
    <>
      <b lang="lt">{closed(line.lt)}</b> {closed(line.en)}
    </>
  );
}

const closed = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Answer({ step, item, verdict }: { step: Step; item: Item; verdict: Verdict }) {
  // Their notes say it all.
  if (step.type === 'table' || step.type === 'pair') return null;
  if (item.kind === 'talk') return <TalkAnswer step={step} talk={item} isRight={verdict.ok} />;
  const lt = plain(item.lt);
  if (step.type === 'number')
    return (
      <>
        <b lang="lt">{closed(lt)}</b> {closed(item.en)}
      </>
    );
  if (step.type === 'ending')
    return (
      <>
        <b lang="lt">{closed(lt)}</b>
        <br />
      </>
    );
  if (!verdict.ok) {
    if (step.type === 'picture')
      return (
        <>
          {capital(item.en)} is <b lang="lt">{lt}</b>.
        </>
      );
    if (step.type === 'word' || step.type === 'meaning')
      return (
        <>
          It means <b>{closed(item.en)}</b>
        </>
      );
    return (
      <>
        It’s <b lang="lt">{closed(lt)}</b>
      </>
    );
  }
  switch (step.type) {
    case 'picture':
    case 'letter':
    case 'word':
    case 'syllables':
      return (
        <>
          <span lang="lt">{lt}</span> means {closed(item.en)}
        </>
      );
    case 'tapHear':
      return <>It means “{item.en}”</>;
    case 'typing':
      // When only marks are missing, the sentence is in the note.
      return (
        <>
          {!verdict.noteLt && <span lang="lt">{closed(lt)}</span>} {closed(capital(item.en))}
        </>
      );
    case 'sentence':
      return <span lang="lt">{closed(lt)}</span>;
    default:
      return verdict.showAnswer ? <>It means “{item.en}”</> : null;
  }
}
