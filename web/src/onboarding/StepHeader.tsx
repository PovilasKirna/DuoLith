import { Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/ProgressBar';

/** Back, and how far along the questions are. */
export function StepHeader({ progress, onBack }: { progress: number; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3.5">
      <button
        type="button"
        aria-label="Back"
        onClick={onBack}
        className="-mx-2 grid size-11 flex-none place-items-center rounded-xl text-muted"
      >
        <Icon name="down" size={26} weight={3} className="rotate-90" />
      </button>
      <ProgressBar value={progress} label="Getting started" className="flex-1" />
    </div>
  );
}
