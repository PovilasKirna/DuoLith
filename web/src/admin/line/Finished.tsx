import type { LinePreview, WrittenLine } from '@/api/admin';
import { DrillChoices } from './DrillChoices';
import { MadeNumber } from './MadeNumber';
import { MadePair } from './MadePair';
import { MadeTable } from './MadeTable';
import { MadeTalk } from './MadeTalk';
import { TryLine } from './TryLine';

type Props = {
  finished: LinePreview['finished'];
  written: WrittenLine;
  /** The text has changed, and the rules haven't answered yet. */
  isOld: boolean;
  isFixed: boolean;
  onChange: (written: WrittenLine) => void;
};

/** What learners get for the text on the screen. */
export function Finished({ finished, written, isOld, isFixed, onChange }: Props) {
  if (written.kind === 'table') return <MadeTable table={finished?.kind === 'table' ? finished : null} />;
  if (written.kind === 'pair') return <MadePair pair={finished?.kind === 'pair' ? finished : null} />;
  if (written.kind === 'number') return <MadeNumber number={finished?.kind === 'number' ? finished : null} />;
  if (written.kind === 'talk') return <MadeTalk talk={finished?.kind === 'talk' ? finished : null} />;
  if (written.kind !== 'frame' && written.kind !== 'drill') return <TryLine item={finished} />;
  const drill = finished?.kind === 'drill' ? finished : null;
  return <DrillChoices drill={drill} written={written} isOld={isOld} isFixed={isFixed} onChange={onChange} />;
}
