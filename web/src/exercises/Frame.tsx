import { type ReactNode, useEffect, useRef } from 'react';
import type { Verdict } from '@/types';
import { Card } from '@/ui/Card';
import { Stork } from '@/ui/Stork';

/** The question, and the exercise under it. Focus starts on the question, so that a screen reader reads it out. */
export function Frame({ title, children }: { title: ReactNode; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="flex flex-1 flex-col gap-5 short:gap-3.5 tiny:gap-2.5 md:flex-none md:gap-8 keyboard:gap-3">
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-2xl font-bold leading-tight outline-none tiny:text-xl md:text-3xl keyboard:text-lg"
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
    <div className="flex flex-wrap items-end gap-[6px] md:mx-auto md:w-full md:max-w-2xl">
      <LessonStork
        verdict={verdict}
        className="w-[72px] min-[352px]:w-[96px] min-[384px]:w-[118px] short:w-[84px] tiny:w-[64px] keyboard:hidden"
      />
      <div className="mb-[24px] min-w-0 grow basis-32 min-[384px]:mb-[44px] short:mb-[24px] tiny:mb-[10px] md:max-w-fit md:basis-auto keyboard:mb-0">
        <Card
          asChild
          className="flex-row flex-wrap items-center gap-3 rounded-2xl px-4 py-3.5 text-xl font-medium leading-snug short:py-2.5 tiny:text-lg keyboard:py-1.5 keyboard:text-lg"
        >
          <div>
            {speaker}
            <p lang={lang} className="max-w-full grow basis-[min-content] wrap-break-word">
              {text}
            </p>
          </div>
        </Card>
        {hint}
      </div>
    </div>
  );
}
