import { Link } from '@tanstack/react-router';
import { type ReactElement, useEffect, useState } from 'react';
import { useProgress } from '@/app/services';
import { MAX_HEARTS } from '@/engine/progress';
import { cx } from '@/lib/cx';
import { Button, buttonClass } from '@/ui/Button';
import { Heart } from '@/ui/Icon';
import { count } from './count';
import { Dialog, DialogClose, DialogTitle } from './Dialog';

export function HeartsDialog({ trigger }: { trigger: ReactElement }) {
  const { hearts } = useProgress().progress;
  const title =
    hearts >= MAX_HEARTS ? 'Full hearts' : hearts ? `${count(hearts, 'heart')} left` : 'Out of hearts';
  return (
    <Dialog trigger={trigger} title={<DialogTitle>{title}</DialogTitle>}>
      <Hearts />
    </Dialog>
  );
}

function Hearts() {
  const { hearts, nextHeartAt, items } = useProgress().progress;
  const now = useNow();
  const full = hearts >= MAX_HEARTS;
  const canPractise = !full && Object.keys(items).length > 0;
  const minutes = nextHeartAt ? Math.max(1, Math.ceil((nextHeartAt - now) / 60_000)) : null;
  return (
    <>
      <div role="img" aria-label={`${hearts} of ${MAX_HEARTS} hearts`} className="flex gap-2">
        {Array.from({ length: MAX_HEARTS }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the hearts are all alike
          <span key={i} className={cx(i >= hearts && 'opacity-30 grayscale')}>
            <Heart size={38} />
          </span>
        ))}
      </div>
      <p className="text-lg leading-snug text-muted">
        {full ? (
          'A wrong answer in a lesson costs one. Practice is free.'
        ) : (
          <>
            {minutes && `The next one comes in ${count(minutes, 'minute')}. `}
            {canPractise && 'A short practice wins one back now.'}
          </>
        )}
      </p>
      {canPractise ? (
        <Link to="/practice/$kind" params={{ kind: 'hearts' }} className={buttonClass()}>
          Practise for a heart
        </Link>
      ) : (
        <DialogClose>
          <Button>OK</Button>
        </DialogClose>
      )}
    </>
  );
}

function useNow(everyMs = 10_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
