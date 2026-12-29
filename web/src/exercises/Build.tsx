import { useCourse, useJudge } from '@/app/services';
import type { ExerciseProps } from '@/types';
import { plain } from './drill';
import { Frame, Prompt } from './Frame';
import { Speaker, SpeakerHint, Speakers, useCanHear } from './Speaker';
import { useSayOnce, useSpeech } from './speech';
import { Tiles } from './Tiles';

/* The three exercises where the answer is built out of word tiles. */

export function Sentence({ step, verdict, onReady }: ExerciseProps<'sentence'>) {
  const item = useCourse().item(step.itemId);
  const judge = useJudge();
  return (
    <Frame title="Say it in Lithuanian">
      <Prompt verdict={verdict} lang="en" text={item.en} />
      <Tiles
        tiles={step.tiles}
        lang="lt"
        verdict={verdict}
        onChange={(words) =>
          onReady(words.length ? () => judge.lithuanian(words.join(' '), item, { strict: true }) : null)
        }
      />
    </Frame>
  );
}

export function Meaning({ step, verdict, onReady }: ExerciseProps<'meaning'>) {
  const item = useCourse().item(step.itemId);
  const judge = useJudge();
  const speech = useSpeech();
  const canHear = useCanHear(item.id);
  useSayOnce(speech, item.id);
  return (
    <Frame title="What does it mean?">
      <Prompt
        verdict={verdict}
        lang="lt"
        text={plain(item.lt)}
        speaker={canHear && <Speaker itemId={item.id} speech={speech} />}
        hint={<SpeakerHint speech={speech} />}
      />
      <Tiles
        tiles={step.tiles}
        lang="en"
        verdict={verdict}
        onChange={(words) => onReady(words.length ? () => judge.english(words.join(' '), item) : null)}
      />
    </Frame>
  );
}

export function TapHear({ step, verdict, onReady }: ExerciseProps<'tapHear'>) {
  const item = useCourse().item(step.itemId);
  const judge = useJudge();
  const speech = useSpeech();
  const canHear = useCanHear(item.id);
  useSayOnce(speech, item.id);
  return (
    <Frame title={canHear ? 'Tap what you hear' : 'Say it in Lithuanian'}>
      {canHear ? (
        <div className="pt-3.5 pb-5.5">
          <Speakers itemId={item.id} speech={speech} />
        </div>
      ) : (
        <Prompt verdict={verdict} lang="en" text={item.en} />
      )}
      <Tiles
        tiles={step.tiles}
        lang="lt"
        verdict={verdict}
        onChange={(words) =>
          onReady(
            words.length
              ? () => judge.lithuanian(words.join(' '), item, { strict: true, heard: canHear })
              : null,
          )
        }
      />
    </Frame>
  );
}
