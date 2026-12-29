import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSound } from '@/app/services';
import { cx } from '@/lib/cx';
import type { ItemId } from '@/types';
import { Icon } from '@/ui/Icon';

type Props = { itemId: ItemId; text: string; onPlayed?: () => void; className?: string };

/** A button that says one line, or nothing when the line has no sound. */
export function Speaker({ itemId, text, onPlayed, className }: Props) {
  const sound = useSound();
  const [refused, setRefused] = useState(0);

  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => setRefused(0), 6000);
    return () => clearTimeout(timer);
  }, [refused]);

  if (!sound.canHear(itemId)) return null;

  async function play() {
    setRefused(0);
    if (await sound.say(itemId)) onPlayed?.();
    else setRefused(Date.now());
  }
  return (
    <>
      <button
        type="button"
        onClick={play}
        className={cx(
          'key grid h-[44px] w-[46px] flex-none place-items-center rounded-[14px] bg-baltic text-white [--key-depth:4px] [--key-edge:var(--color-baltic-edge)]',
          className,
        )}
      >
        <span className="sr-only">
          Listen to <span lang="lt">{text}</span>
        </span>
        <Icon name="vol" size={24} />
      </button>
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
