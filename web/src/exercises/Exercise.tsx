import type { ComponentType } from 'react';
import type { ExerciseProps, StepType } from '@/types';
import { Meaning, Sentence, TapHear } from './Build';
import { BuildWord } from './BuildWord';
import { Ending } from './Ending';
import { FillTable } from './FillTable';
import { Letter } from './Letter';
import { Match } from './Match';
import { PickMeaning } from './PickMeaning';
import { PickNumber } from './PickNumber';
import { PickPicture } from './PickPicture';
import { Talk } from './Talk';
import { Typing } from './Typing';
import { WhoWhom } from './WhoWhom';

/** All but the cards, which have a screen of their own. */
export type ExerciseType = Exclude<StepType, 'card'>;

const exercises: { [T in ExerciseType]: ComponentType<ExerciseProps<T>> } = {
  letter: Letter,
  picture: PickPicture,
  word: PickMeaning,
  syllables: BuildWord,
  meaning: Meaning,
  sentence: Sentence,
  tapHear: TapHear,
  typing: Typing,
  ending: Ending,
  table: FillTable,
  pair: WhoWhom,
  number: PickNumber,
  talk: Talk,
  reply: Talk,
  match: Match,
};

/** Shows the exercise for any step. */
export function Exercise(props: ExerciseProps<ExerciseType>) {
  const Component = exercises[props.step.type] as ComponentType<ExerciseProps<ExerciseType>>;
  return <Component {...props} />;
}
