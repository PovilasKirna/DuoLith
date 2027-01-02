import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { markTalk } from '@/engine/judge';
import { cn } from '@/lib/cn';
import type { ExerciseProps, Talk as TalkItem, TalkQuestion } from '@/types';
import { TalkBubble } from '@/ui/TalkBubble';
import { Frame } from './Frame';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { Speaker, SpeakerHint } from './Speaker';
import { useTalkSound } from './talkSound';

/** Two people talk, and there's a question about it, or a line of it is missing. */
export function Talk({ step, verdict, onReady }: ExerciseProps<'talk'> | ExerciseProps<'reply'>) {
  const talk = useCourse().item(step.itemId) as TalkItem;
  const asked = talk.questions[step.question] as TalkQuestion;
  const sound = useSound();
  const [openedAt] = useState(Date.now);
  /** Also when they say so while the talk is on the screen, which then stays behind the message. */
  const cannotListen = (useProgress().progress.noListeningUntil ?? 0) > openedAt;
  const [picked, setPicked] = useState<string | null>(null);
  const isOver = !!verdict;
  const isReply = step.type === 'reply';
  /** The line after the one to reply to. They're counted from 1, so its place is the same number. */
  const missing = isReply ? asked.replyTo : null;
  const recordings = sound.linesOf(talk.id);
  /** A lesson can be older than its recordings. When one is gone since, they read it. */
  const hasSound = step.way !== 'written' && recordings.every(Boolean);

  const count = isOver ? talk.turns.length : (missing ?? talk.turns.length);
  const { speech, playing, isMissing, sayLine } = useTalkSound(
    talk.id,
    count,
    hasSound && !isOver && !cannotListen,
  );
  const isHidden = step.way === 'heard' && hasSound && !isOver && !isMissing;
  /** When only some lines have a recording, those can be heard. */
  const canPlay = (at: number) => !!recordings[at] && !cannotListen;

  const rightAnswer = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!isOver) return;
    sound.stop();
    rightAnswer.current?.scrollIntoView({ block: 'nearest' });
  }, [sound, isOver]);

  const pick = (option: string) => {
    sound.effect('tap');
    setPicked(option);
    onReady({ given: option, mark: () => markTalk(asked, option) });
  };
  useNumberKeys(step.options, pick, !isOver);

  const noteRight = (element: HTMLElement | null) => {
    rightAnswer.current = element;
  };
  const options = isOver
    ? step.options.filter((option) => option === picked || option === asked.answer)
    : step.options;
  const turns = talk.turns.slice(0, isOver || missing === null ? undefined : missing + 1);

  return (
    <Frame title={asked.question}>
      <div className="flex flex-1 flex-col gap-3.5 short:-mt-1.5 short:gap-2 md:mx-auto md:w-full md:max-w-4xl md:flex-none md:flex-row md:items-center md:gap-12">
        <section
          aria-label="The talk"
          className={cn('flex flex-col gap-2 md:flex-1', isOver && isReply && 'md:mx-auto md:max-w-lg')}
        >
          <div className={cn('flex items-center gap-2.5 short:items-start', hasSound && 'min-h-12')}>
            {/* The hint stands where the title was, so that nothing moves. */}
            <div className="flex-1 text-base text-muted">
              <SpeakerHint speech={speech} className="peer *:pt-0" />
              <p className="peer-not-empty:hidden">{talk.en}</p>
            </div>
            {hasSound && (
              <>
                <Speaker itemId={talk.id} speech={speech} label="Listen to the whole talk" />
                <Speaker itemId={talk.id} speech={speech} slow />
              </>
            )}
          </div>
          {isMissing && !isOver && (
            <p role="status" className="text-base text-muted">
              The sound didn’t load, so here it is in writing.
            </p>
          )}
          <ol className={cn('flex flex-col gap-2 short:gap-1', hasSound && !isMissing && 'short:-mt-7')}>
            {turns.map((turn, at) => {
              const side = turn.who === talk.turns[0]?.who ? 'left' : 'right';
              const isFirst = talk.turns.findIndex(({ who }) => who === turn.who) === at;
              const sayIt = canPlay(at) ? () => sayLine(at) : undefined;
              return (
                <Turn
                  // biome-ignore lint/suspicious/noArrayIndexKey: the lines never change places, and can be the same.
                  key={at}
                  who={turn.who}
                  side={side}
                  isFirst={isFirst}
                  ref={at === missing ? noteRight : null}
                >
                  {at !== missing ? (
                    <TalkBubble
                      side={side}
                      look={at === playing ? 'playing' : 'usual'}
                      label={isHidden ? `Listen to ${turn.who}` : undefined}
                      onSay={sayIt}
                    >
                      {isHidden ? <Waves text={turn.lt} /> : <Line {...turn} withEnglish={isOver} />}
                    </TalkBubble>
                  ) : !isOver ? (
                    <TalkBubble side={side} look={picked ? 'picked' : 'missing'}>
                      {picked ? <span lang="lt">{picked}</span> : <MissingLine />}
                    </TalkBubble>
                  ) : (
                    <>
                      {!verdict.ok && <WrongLine side={side}>{picked}</WrongLine>}
                      <TalkBubble side={side} look="right" onSay={sayIt}>
                        <Line {...turn} withEnglish />
                        <span className="sr-only">, right</span>
                      </TalkBubble>
                    </>
                  )}
                </Turn>
              );
            })}
          </ol>
        </section>
        {!(isOver && isReply) && (
          <div
            className={cn(
              'mt-auto flex flex-col pb-3 short:gap-2 short:pb-1.5 md:mt-0 md:flex-1 md:gap-4',
              isOver ? 'gap-2' : 'gap-3.5',
            )}
          >
            {options.map((option) => (
              <div
                key={option}
                ref={!isReply && option === asked.answer ? noteRight : null}
                className="grid scroll-mb-3"
              >
                <Option
                  index={step.options.indexOf(option)}
                  lang={isReply ? 'lt' : 'en'}
                  state={optionState(option === picked, option === asked.answer, verdict)}
                  picked={option === picked}
                  disabled={isOver}
                  onPick={() => pick(option)}
                  badge="top-1/2 right-4 -translate-y-1/2"
                  mark="top-1/2 right-2.5 -translate-y-1/2 md:right-4"
                  className={cn(
                    'px-4.5 py-2 pr-11 text-left text-lg leading-snug font-medium short:min-h-11 short:py-1 md:min-h-18 md:pointer-fine:pr-16',
                    isOver ? 'min-h-12' : 'min-h-15',
                  )}
                >
                  {option}
                </Option>
              </div>
            ))}
          </div>
        )}
      </div>
    </Frame>
  );
}

type Side = 'left' | 'right';
type TurnProps = {
  who: string;
  side: Side;
  /** Their name is only over the first thing they say. */
  isFirst: boolean;
  ref: Ref<HTMLLIElement>;
  children: ReactNode;
};

const Turn = ({ who, side, isFirst, ref, children }: TurnProps) => (
  <li ref={ref} className="flex scroll-mb-3 flex-col gap-1">
    <span
      className={cn(
        'px-1.5 text-sm leading-none font-semibold text-muted',
        side === 'right' && 'self-end',
        !isFirst && 'sr-only',
      )}
    >
      {who}
    </span>
    {children}
  </li>
);

const WrongLine = ({ side, children }: { side: Side; children: ReactNode }) => (
  <TalkBubble side={side} look="wrong">
    <s lang="lt" className="decoration-2">
      {children}
    </s>
    <span className="sr-only">, wrong</span>
  </TalkBubble>
);

const Line = ({ lt, en, withEnglish }: { lt: string; en: string; withEnglish: boolean }) => (
  <span className="flex min-w-0 flex-col">
    <span lang="lt">{lt}</span>
    {withEnglish && <span className="text-base leading-tight font-normal text-muted">{en}</span>}
  </span>
);

const MissingLine = () => (
  <>
    <span aria-hidden="true">?</span>
    <span className="sr-only">The missing line</span>
  </>
);

const BARS = [7, 13, 20, 11, 17, 8, 19, 13, 6, 15, 21, 10, 16, 7, 12];
const FEWEST_BARS = 7;
const BARS_FOR_A_LETTER = 0.62;

/** In place of the text while it's only heard. A longer line has more of them. */
function Waves({ text }: { text: string }) {
  const count = Math.max(FEWEST_BARS, Math.round(text.length * BARS_FOR_A_LETTER));
  const bars = BARS.slice(0, count);
  return (
    <svg
      aria-hidden="true"
      width={bars.length * 8}
      height={24}
      viewBox={`0 0 ${bars.length * 8} 24`}
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      className="shrink"
    >
      <path d={bars.map((height, i) => `M${4 + i * 8} ${14 - height / 2}v${height - 4}`).join('')} />
    </svg>
  );
}
