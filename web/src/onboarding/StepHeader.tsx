import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/ProgressBar';

/** Back, and how far along the questions are. */
export function StepHeader({ progress, onBack }: { progress: number; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3.5">
      <Button variant="ghost" size="icon" aria-label="Back" onClick={onBack} className="-mx-2">
        <Icon name="back" size={26} weight={3} />
      </Button>
      <ProgressBar value={progress} label="Getting started" className="flex-1" />
    </div>
  );
}
