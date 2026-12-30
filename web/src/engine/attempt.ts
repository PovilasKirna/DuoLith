import type { Attempt, Step } from '@/types';

const MAX_LENGTH = 200;

function exerciseOf(step: Step): string {
  if (step.type === 'tapHear') return 'tap-hear';
  if (step.type === 'typing') return step.heard ? 'dictation' : 'typing';
  return step.type;
}

/** The server refuses longer text, and control characters or half an emoji, which cutting can leave. */
const clean = (text: string) =>
  text
    .slice(0, MAX_LENGTH)
    .replace(/[\p{Cc}\p{Cs}]/gu, ' ')
    .trim();

/** What is saved about an answer, to see what people try. */
export const attemptOf = (step: Step, given: string | null): Attempt => ({
  exercise: exerciseOf(step),
  given: given === null ? null : clean(given),
});
