import type { ComponentType } from 'react';
import type { ExerciseProps, StepType } from '@/types';
import { Meaning, Sentence, TapHear } from './Build';
import { Ending } from './Ending';
import { Letter } from './Letter';
import { Match } from './Match';
import { PickMeaning } from './PickMeaning';
import { PickPicture } from './PickPicture';
import { Typing } from './Typing';

const exercises: { [T in StepType]: ComponentType<ExerciseProps<T>> } = {
  letter: Letter,
  picture: PickPicture,
  word: PickMeaning,
  meaning: Meaning,
  sentence: Sentence,
  tapHear: TapHear,
  typing: Typing,
  ending: Ending,
  match: Match,
};

/** Shows the exercise for any step. */
export function Exercise(props: ExerciseProps<StepType>) {
  const Component = exercises[props.step.type] as ComponentType<ExerciseProps<StepType>>;
  return <Component {...props} />;
}
