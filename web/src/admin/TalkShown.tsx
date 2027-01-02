import { cn } from '@/lib/cn';
import type { Talk } from '@/types';
import { Icon } from '@/ui/Icon';
import { placeIn, TalkBubble, TalkTurn } from '@/ui/TalkBubble';

/** All of a talk in writing, and each of its questions with its answers. */
export function TalkShown({ turns, questions }: Pick<Talk, 'turns' | 'questions'>) {
  return (
    <div className="flex flex-col gap-5 text-left">
      <ol aria-label="The talk" className="flex flex-col gap-2">
        {turns.map(({ who, lt, en }, at) => {
          const { side, isFirst } = placeIn(turns, at);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: the lines never change places, and can be the same.
            <TalkTurn key={at} who={who} side={side} isFirst={isFirst}>
              <TalkBubble side={side}>
                <span className="flex min-w-0 flex-col">
                  <span lang="lt">{lt}</span>
                  <span className="text-base leading-tight font-normal text-muted">{en}</span>
                </span>
              </TalkBubble>
            </TalkTurn>
          );
        })}
      </ol>
      {questions.map(({ question, answer, wrong, replyTo }) => (
        <section key={answer} aria-label={question} className="flex flex-col gap-1.5">
          <p className="leading-snug font-semibold">
            {question}
            {replyTo !== null && (
              <span className="block text-sm font-normal text-muted">
                Line {replyTo + 1} is missing then.
              </span>
            )}
          </p>
          <ul lang={replyTo === null ? undefined : 'lt'} className="flex flex-col gap-1 leading-snug">
            {[answer, ...wrong].map((option, at) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two can be the same, which is then a problem of the talk.
              <li key={at} className={cn('flex items-start gap-2', at ? 'text-muted' : 'text-right-ink')}>
                <Icon name={at ? 'x' : 'check'} size={18} weight={3} className="mt-0.5 shrink-0" />
                <span className="min-w-0 wrap-anywhere">
                  {option}
                  <span lang="en" className="sr-only">
                    {at ? ', wrong' : ', right'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
