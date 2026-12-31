import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSound } from '@/app/services';
import type { ItemId } from '@/types';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';

type PlayProps = {
  text: string;
  slow?: boolean;
  /** Resolves false when there was no sound. */
  play: () => Promise<boolean>;
  onPlayed?: () => void;
  className?: string;
};

/** A button that says something, and tells when it couldn't. */
export function PlayButton({ text, slow = false, play, onPlayed, className }: PlayProps) {
  const [refused, setRefused] = useState(0);

  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => setRefused(0), 6000);
    return () => clearTimeout(timer);
  }, [refused]);

  async function press() {
    setRefused(0);
    if (await play()) onPlayed?.();
    else setRefused(Date.now());
  }
  return (
    <>
      <Button variant="info" size="icon" onClick={press} className={className}>
        <span className="sr-only">
          {slow ? 'Listen slowly to' : 'Listen to'} <span lang="lt">{text}</span>
        </span>
        <Icon name={slow ? 'slow' : 'vol'} size={24} />
      </Button>
      {refused > 0 &&
        createPortal(
          <p
            role="alert"
            className="fixed inset-x-4 bottom-28 z-30 mx-auto w-fit max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-ground"
          >
            There was no sound. Tap the speaker to try again.
          </p>,
          document.body,
        )}
    </>
  );
}

type Props = Omit<PlayProps, 'play'> & { itemId: ItemId };

/** Says one line. There's no button when the line has no sound. */
export function Speaker({ itemId, ...rest }: Props) {
  const sound = useSound();
  const play = () => (rest.slow ? sound.say(itemId, { slow: true }) : sound.say(itemId));
  return sound.canHear(itemId) ? <PlayButton play={play} {...rest} /> : null;
}
