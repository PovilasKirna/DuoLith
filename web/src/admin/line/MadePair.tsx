import type { LinePreview } from '@/api/admin';
import { Card, CardTitle } from '@/ui/Card';
import { Scene } from '@/ui/Scene';

type Props = {
  /** Null while something is wrong with it. */
  pair: Extract<LinePreview['finished'], { kind: 'pair' }> | null;
};

/** The two answers that learners choose from. */
export function MadePair({ pair }: Props) {
  if (!pair)
    return (
      <Card>
        <CardTitle>As learners get it</CardTitle>
        <p className="text-muted">There’s nothing to show until its problem is solved.</p>
      </Card>
    );
  return (
    <Card>
      <CardTitle>{pair.question}</CardTitle>
      <Answer name="Right" text={pair.en} who={pair.who} whom={pair.whom} />
      <Answer name="Wrong" text={pair.swapped} who={pair.whom} whom={pair.who} />
      <p className="leading-snug">{pair.tip}</p>
    </Card>
  );
}

function Answer({ name, text, who, whom }: Record<'name' | 'text' | 'who' | 'whom', string>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-line p-3.5">
      <Scene who={who} whom={whom} />
      <p>
        {name}: <b className="font-semibold">{text}</b>
      </p>
    </div>
  );
}
