import { type ReactNode, useEffect, useRef } from 'react';
import type { Verdict } from '@/types';
import { Stork } from '@/ui/Stork';

/** The question, and the exercise under it. Focus starts on the question, so that a screen reader reads it out. */
export function Frame({ title, children }: { title: ReactNode; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="flex flex-1 flex-col gap-5 md:flex-none md:gap-8">
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-[1.5625rem] font-bold leading-tight outline-none md:text-[2.125rem]"
      >
        {title}
      </h1>
      {children}
    </div>
  );
}

const moodFor = (verdict: Verdict | null) => (!verdict ? 'idle' : verdict.ok ? 'happy' : 'sad');

export function LessonStork({ verdict, className }: { verdict: Verdict | null; className: string }) {
  return (
    <span className={`shrink-0 [&>svg]:h-auto [&>svg]:w-full ${className}`}>
      <Stork mood={moodFor(verdict)} />
    </span>
  );
}

type PromptProps = {
  verdict: Verdict | null;
  lang: 'lt' | 'en';
  text: string;
  speaker?: ReactNode;
  hint?: ReactNode;
};

/**
 * The stork saying the line in question. On narrow phones the stork shrinks, and the speaker moves above the text
 * when the longest word doesn't fit beside it.
 */
export function Prompt({ verdict, lang, text, speaker, hint }: PromptProps) {
  return (
    <div className="flex items-end gap-1.5">
      <LessonStork verdict={verdict} className="w-18 min-[22rem]:w-24 min-[24rem]:w-29.5" />
      <div className="mb-6 min-w-0 flex-1 md:flex-initial min-[24rem]:mb-11">
        <div className="flex flex-wrap items-center gap-3 rounded-[18px] border-2 border-line px-4 py-3.5 text-xl font-medium leading-snug">
          {speaker}
          <p lang={lang} className="max-w-full grow basis-min wrap-break-word">
            {text}
          </p>
        </div>
        {hint}
      </div>
    </div>
  );
}
