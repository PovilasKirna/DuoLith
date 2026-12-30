import { useCourse, useJudge } from '@/app/services';
import { plain } from '@/engine/text';
import type { ExerciseProps, Reply, Verdict } from '@/types';
import { Frame, Prompt } from './Frame';
import { Speaker, SpeakerHint, Speakers, useCanHear } from './Speaker';
import { useSayOnce, useSpeech } from './speech';
import { Tiles } from './Tiles';

/* The three exercises where the answer is built out of word tiles. */

function replyWith(words: string[], mark: (given: string) => Verdict): Reply | null {
  const given = words.join(' ');
  return given ? { given, mark: () => mark(given) } : null;
}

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
          onReady(replyWith(words, (given) => judge.lithuanian(given, item, { strict: true })))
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
        onChange={(words) => onReady(replyWith(words, (given) => judge.english(given, item)))}
      />
    </Frame>
  );
}

export function TapHear({ step, verdict, onReady }: ExerciseProps<'tapHear'>) {
  const item = useCourse().item(step.itemId);
  const judge = useJudge();
  const speech = useSpeech();
  useSayOnce(speech, item.id);
  return (
    <Frame title="Tap what you hear">
      <div className="pt-3.5 pb-5.5 short:pt-1 short:pb-1">
        <Speakers itemId={item.id} speech={speech} />
      </div>
      <Tiles
        tiles={step.tiles}
        lang="lt"
        verdict={verdict}
        onChange={(words) =>
          onReady(replyWith(words, (given) => judge.lithuanian(given, item, { strict: true, heard: true })))
        }
      />
    </Frame>
  );
}
