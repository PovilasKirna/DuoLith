import { useCallback, useEffect, useState } from 'react';
import { type AdminLine, type CreditsUsed, readCredits } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { Button, Buttons } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Problem } from '@/ui/Problem';
import { ProgressBar } from '@/ui/ProgressBar';
import { inCredits } from './order';
import { priceOfAll, toMake, useMany } from './useMany';

/** So many credits aren't spent with one press. */
const ASK_ABOVE = 500;

/** Making a recording for each of these lines. The parts stand in different places of the page. */
export function useMakeMany(lines: AdminLine[], isWanted: boolean) {
  const wide = useIsWide();
  const [credits, setCredits] = useState<CreditsUsed | null>(null);
  const [isAsking, setAsking] = useState(false);
  // Without an answer, the button stays off.
  const load = useCallback(() => void readCredits().then(setCredits, () => {}), []);
  useEffect(() => {
    if (isWanted) load();
  }, [isWanted, load]);
  const { run, problem, start, stop } = useMany(load);

  const left = toMake(lines);
  const price = priceOfAll(left);
  const begin = () => {
    setAsking(false);
    void start(left);
  };
  // While they're being made, it can still be stopped from another list.
  if (!isWanted && !run) return { current: null, button: null, state: null, used: null };

  const button = run ? (
    <Button variant="secondary" size={wide ? 'side' : undefined} onClick={stop}>
      Stop
    </Button>
  ) : (
    left.length > 0 && (
      <Button
        variant={wide ? 'default' : 'secondary'}
        size={wide ? 'side' : undefined}
        disabled={!credits?.canMake}
        onClick={price > ASK_ABOVE ? () => setAsking(true) : begin}
      >
        {wide ? 'Make one for each' : 'Make all'}, {inCredits(price)}
      </Button>
    )
  );

  const state = (
    <>
      {credits && !credits.canMake && (
        <p className="text-sm text-muted">
          New ones can’t be made here. This site doesn’t have the key for ElevenLabs.
        </p>
      )}
      {run && (
        <div className="flex items-center gap-4">
          <ProgressBar className="h-3 flex-1" label="Made" value={run.done} max={run.total} />
          <b>
            {run.done} of {run.total} made
          </b>
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      <Dialog open={isAsking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogTitle>Make {left.length.toLocaleString('en-GB')} recordings?</DialogTitle>
          <DialogDescription>
            That costs {inCredits(price)}. They’re made one after the other, and you can stop.
          </DialogDescription>
          <Buttons>
            <Button variant="secondary" onClick={begin}>
              Make them
            </Button>
            <Button onClick={() => setAsking(false)}>Not now</Button>
          </Buttons>
        </DialogContent>
      </Dialog>
    </>
  );

  return { current: run?.current ?? null, button, state, used: credits && <Used credits={credits} /> };
}

function Used({ credits: { used } }: { credits: CreditsUsed }) {
  const total = used.reduce((sum, { credits }) => sum + credits, 0);
  const each = used.map(
    ({ name, credits }) => `${name ?? 'Someone who left'} ${credits.toLocaleString('en-GB')}`,
  );
  return (
    <p className="text-muted">
      <b className="text-ink">{total ? inCredits(total) : 'No credits'} used this month.</b>
      {used.length > 0 && ` ${each.join(', ')}.`}
    </p>
  );
}
