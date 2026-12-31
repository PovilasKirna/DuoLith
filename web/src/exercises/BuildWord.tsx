import { useCourse } from '@/app/services';
import { markSpelling } from '@/engine/judge';
import { syllablesOf } from '@/engine/syllables';
import { useIsWide } from '@/layout/useMedia';
import type { ExerciseProps, Word } from '@/types';
import { hasPicture, Picture } from '@/ui/Picture';
import { Frame } from './Frame';
import { Speakers, useCanHear } from './Speaker';
import { useSayOnce, useSpeech } from './speech';
import { Tiles } from './Tiles';

export function BuildWord({ step, verdict, onReady }: ExerciseProps<'syllables'>) {
  const word = useCourse().item(step.itemId) as Word;
  const speech = useSpeech();
  const canHear = useCanHear(word.id);
  const wide = useIsWide();
  useSayOnce(speech, word.id);
  const count = syllablesOf(word).length;
  return (
    <Frame title="Build the word">
      <div className="flex flex-1 flex-wrap items-center justify-center gap-x-9 gap-y-4 md:flex-none">
        {hasPicture(word.id) ? (
          <span role="img" aria-label={word.en}>
            <Picture itemId={word.id} className="size-37.5 short:size-24 tiny:size-18 md:size-28" />
          </span>
        ) : (
          <p className="min-w-0 text-3xl font-bold wrap-anywhere">{word.en}</p>
        )}
        {canHear && <Speakers itemId={word.id} speech={speech} stacked={!wide} />}
      </div>
      <Tiles
        tiles={step.tiles}
        slots={count}
        lang="lt"
        verdict={verdict}
        onChange={(parts) => {
          const given = parts.join('');
          onReady(parts.length === count ? { given, mark: () => markSpelling(word, given) } : null);
        }}
      />
    </Frame>
  );
}
