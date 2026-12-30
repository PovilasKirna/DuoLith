import type { Attempt, Step } from '@/types';

const MAX_LENGTH = 200;

function exerciseOf(step: Step): string {
  if (step.type === 'tapHear') return 'tap-hear';
  if (step.type === 'typing') return step.heard ? 'dictation' : 'typing';
  return step.type;
}

const withoutBroken = (text: string) => text.replace(/[\p{Cc}\p{Cs}]/gu, ' ').trim();

/** The server refuses longer text, and control characters or half an emoji, which cutting can leave. */
const clean = (text: string) => withoutBroken(withoutBroken(text).slice(0, MAX_LENGTH));

/** What is saved about an answer, to see what people try. */
export const attemptOf = (step: Step, given: string | null): Attempt => ({
  exercise: exerciseOf(step),
  given: given === null ? null : clean(given),
});
