import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { hasOwnUseForEnter, useLessonKeys, useNumberKeys } from '@/exercises/keys';
import { Speaker, SpeakerHint, useCanHear } from '@/exercises/Speaker';
import { useSayOnce, useSpeech } from '@/exercises/speech';
import type { ItemId } from '@/types';
import { Button } from '@/ui/Button';
import { hasPicture, Picture } from '@/ui/Picture';

type Props = {
  itemId: ItemId;
  /** They judge themselves. */
  onAnswer: (knewIt: boolean) => void;
};

/** A word to turn over. Give it a `key` for the next one. */
export function CardScreen({ itemId, onAnswer }: Props) {
  const word = useCourse().item(itemId);
  const canHear = useCanHear(itemId);
  const sound = useSound();
  useEffect(() => () => sound.stop(), [sound]);
  const speech = useSpeech();
  useSayOnce(speech, itemId);
  const [isTurned, setIsTurned] = useState(false);
  const text = useRef<HTMLDivElement>(null);
  // Also after turning it, because the button that did it is gone. A screen reader then reads both sides.
  // biome-ignore lint/correctness/useExhaustiveDependencies(isTurned): it's when, not what
  useEffect(() => text.current?.focus({ preventScroll: true }), [isTurned]);

  const turn = () => setIsTurned(true);
  useNumberKeys([false, true], onAnswer, isTurned);
  useLessonKeys((event) => {
    if (isTurned || event.key !== 'Enter' || event.repeat || hasOwnUseForEnter(document.activeElement))
      return;
    event.preventDefault();
    turn();
  });

  return (
    <>
      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full max-w-[620px] flex-col px-[20px] pt-3.5 pb-4 md:py-8">
          <motion.section
            key={String(isTurned)}
            initial={isTurned ? { rotateY: -80 } : false}
            animate={{ rotateY: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="flex flex-1 flex-col items-center justify-center gap-4.5 rounded-[30px] border-2 border-line bg-panel p-6 text-center tiny:gap-2.5 tiny:p-3.5 shadow-[0_7px_0_var(--color-edge)]"
          >
            <div
              ref={text}
              tabIndex={-1}
              className="flex max-w-full flex-col items-center gap-4.5 outline-none tiny:gap-2"
            >
              {isTurned && hasPicture(itemId) && (
                <Picture itemId={itemId} className="size-42 short:size-28 tiny:size-22" />
              )}
              <h1
                lang="lt"
                className="max-w-full text-[clamp(1.75rem,11vw,2.625rem)] leading-[1.1] font-extrabold wrap-break-word"
              >
                {word.lt}
              </h1>
              {isTurned && <p className="max-w-full text-2xl text-muted wrap-break-word">{word.en}</p>}
            </div>
            {canHear && <Speaker itemId={itemId} speech={speech} size="medium" />}
            <SpeakerHint speech={speech} />
          </motion.section>
        </div>
      </main>
      <footer className="shrink-0 md:border-t-2 md:border-line">
        <div className="mx-auto flex max-w-[65rem] flex-col gap-3 px-[20px] pt-2 pb-[max(26px,env(safe-area-inset-bottom))] short:pb-[max(16px,env(safe-area-inset-bottom))] md:min-h-33.5 md:flex-row md:items-center md:gap-4 md:py-6">
          <p className="hidden flex-1 text-base text-muted md:pointer-fine:block">
            {isTurned ? 'Press 1 for “Not yet”, 2 for “I knew it”' : 'Press Enter to turn it over'}
          </p>
          {isTurned ? (
            <>
              <Button variant="secondary" size="fit" onClick={() => onAnswer(false)}>
                Not yet
              </Button>
              <Button size="fit" onClick={() => onAnswer(true)}>
                I knew it
              </Button>
            </>
          ) : (
            <Button size="fit" onClick={turn}>
              Turn it over
            </Button>
          )}
        </div>
      </footer>
    </>
  );
}
