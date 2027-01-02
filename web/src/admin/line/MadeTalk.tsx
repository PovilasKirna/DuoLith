import type { LinePreview } from '@/api/admin';
import { Card, CardTitle } from '@/ui/Card';
import { TalkShown } from '../TalkShown';
import { NothingMade } from './NothingMade';

type Props = {
  /** Null while something is wrong with it. */
  talk: Extract<LinePreview['finished'], { kind: 'talk' }> | null;
};

/** The talk, and every question that learners can get about it. */
export function MadeTalk({ talk }: Props) {
  if (!talk) return <NothingMade />;
  return (
    <Card>
      <CardTitle>{talk.en}</CardTitle>
      <TalkShown {...talk} />
    </Card>
  );
}
