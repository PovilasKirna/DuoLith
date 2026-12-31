import type { Step } from '@/types';

const optionCount = (step: Step) =>
  'options' in step ? step.options.length : 'tiles' in step ? step.tiles.length : 0;

/** Which keys to use. Only for a computer. */
export function KeyHint({ step }: { step: Step }) {
  const count = optionCount(step);
  return (
    <p className="hidden flex-1 text-center text-base text-muted md:pointer-fine:block">
      {count
        ? `Press 1 ${count === 2 ? 'or' : 'to'} ${Math.min(count, 9)} to choose, Enter to check`
        : 'Press Enter to check'}
    </p>
  );
}
