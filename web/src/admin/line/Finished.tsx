import type { LinePreview, WrittenLine } from '@/api/admin';
import { DrillChoices } from './DrillChoices';
import { TryLine } from './TryLine';

type Props = {
  finished: LinePreview['finished'];
  written: WrittenLine;
  isFixed: boolean;
  onChange: (written: WrittenLine) => void;
};

/** What learners get for the text on the screen. */
export function Finished({ finished, written, isFixed, onChange }: Props) {
  if (written.kind !== 'frame' && written.kind !== 'drill') return <TryLine item={finished} />;
  const drill = finished?.kind === 'drill' ? finished : null;
  return <DrillChoices drill={drill} written={written} isFixed={isFixed} onChange={onChange} />;
}
