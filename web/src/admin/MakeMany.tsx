import { useEffect, useEffectEvent, useState } from 'react';
import { type CreditsUsed, PanelClosed, readCredits } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { Button, Buttons } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Problem } from '@/ui/Problem';
import { ProgressBar } from '@/ui/ProgressBar';
import { useCheck } from './CheckData';
import type { Entry } from './entries';
import { inCredits } from './order';
import { useAdmin } from './useAdmin';
import { priceOfAll, toMake } from './useMany';

/** So many credits aren't spent with one press. */
const ASK_ABOVE = 500;

type Options = {
  entries: Entry[];
  /** Whether this list is about sounds, and this person may make them. */
  isWanted: boolean;
  /** Not while the list on the screen is still the one from before a change. */
  isReady: boolean;
};

/** Making a recording for each of these. The parts stand in different places of the page. */
export function useMakeMany({ entries, isWanted, isReady }: Options) {
  const wide = useIsWide();
  const { close } = useAdmin();
  const { many, said } = useCheck();
  const { run, problem, notCut, start, stop } = many;
  const [credits, setCredits] = useState<CreditsUsed | 'failed' | null>(null);
  const [isAsking, setAsking] = useState(false);
  const isRunning = !!run;
  const load = useEffectEvent(() => {
    readCredits().then(setCredits, (error) => {
      if (error instanceof PanelClosed) close(error.why);
      else setCredits('failed');
    });
  });
  const [tries, setTries] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies(tries): Asking again is one more try.
  useEffect(() => {
    if (isWanted && !isRunning) load();
  }, [isWanted, isRunning, tries]);

  const left = toMake(entries, said);
  const price = priceOfAll(left);
  const known = credits !== 'failed' && credits;
  const canMake = known ? known.canMake : false;
  const begin = () => {
    setAsking(false);
    void start(left);
  };
  // While they're being made, it can still be stopped from another list.
  if (!isWanted && !run) return { button: null, state: null, used: null };

  const button = run ? (
    <Button variant="secondary" size={wide ? 'side' : undefined} onClick={stop}>
      Stop
    </Button>
  ) : (
    left.length > 0 && (
      <Button
        variant={wide ? 'default' : 'secondary'}
        size={wide ? 'side' : undefined}
        disabled={!canMake || !isReady}
        onClick={price > ASK_ABOVE ? () => setAsking(true) : begin}
      >
        {wide ? 'Make one for each' : 'Make all'}, {inCredits(price)}
      </Button>
    )
  );

  const state = (
    <>
      {credits === 'failed' && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Problem>Making new ones isn’t possible without a connection.</Problem>
          <Button variant="secondary" size="sm" onClick={() => setTries(tries + 1)}>
            Try again
          </Button>
        </div>
      )}
      {known && !canMake && (
        <p className="text-sm text-muted">
          New ones can’t be made here. This site doesn’t have the key for ElevenLabs.
        </p>
      )}
      {run && (
        <div className="flex items-center gap-4">
          <ProgressBar className="h-3 flex-1" label="Made" value={run.done} max={run.total} />
          <b>
            {run.done - notCut.length} of {run.total} made
          </b>
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      {notCut.length > 0 && (
        <p role="status" className="wrap-anywhere">
          Paid, but the words before it couldn’t be cut off:{' '}
          <span lang="lt" className="font-semibold">
            {notCut.map(({ lt }) => lt).join(', ')}
          </span>
        </p>
      )}
      <Dialog open={isAsking} onOpenChange={setAsking}>
        <DialogContent uninvited>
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

  return { button, state, used: known && <Used credits={known} /> };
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
