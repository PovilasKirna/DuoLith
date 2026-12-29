import { motion } from 'motion/react';
import { useSound } from '@/app/services';
import { cx } from '@/lib/cx';
import type { ItemId } from '@/types';
import { Icon } from '@/ui/Icon';
import type { Speech } from './speech';

const sizes = {
  small: { button: 'size-11 rounded-[13px] [--key-depth:4px]', icon: 24 },
  medium: { button: 'h-13.5 w-14 rounded-2xl', icon: 30 },
  large: { button: 'h-27 w-28 rounded-[25px] [--key-depth:7px]', icon: 60 },
};

type Props = {
  itemId: ItemId;
  speech: Speech;
  size?: keyof typeof sizes;
  slow?: boolean;
};

export function Speaker({ itemId, speech, size = 'small', slow = false }: Props) {
  const { button, icon } = sizes[size];
  return (
    <button
      type="button"
      aria-label={slow ? 'Listen slowly' : 'Listen'}
      onClick={() => speech.say(itemId, { slow })}
      className={cx(
        'key relative grid shrink-0 place-items-center bg-baltic text-white [--key-edge:var(--color-baltic-edge)]',
        button,
      )}
    >
      {!slow && speech.plays > 0 && (
        <motion.span
          key={speech.plays}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] border-4 border-baltic"
          initial={{ opacity: 0.5, scale: 1 }}
          animate={{ opacity: 0, scale: 1.4 }}
          transition={{ duration: 0.5, ease: 'easeOut', repeat: 1 }}
        />
      )}
      <Icon name={slow ? 'slow' : 'vol'} size={icon} weight={size === 'large' ? 2 : 2.4} />
    </button>
  );
}

/** Tells the learner to start the sound, when it didn't start by itself. */
export function SpeakerHint({ speech, className }: { speech: Speech; className?: string }) {
  const show = speech.state === 'refused' || speech.state === 'repeat';
  return (
    <div role="status" className={cx('text-base text-muted', className)}>
      {show && <p className="pt-3">Tap the speaker to listen</p>}
    </div>
  );
}

/** The large speaker with its slow twin, for exercises that are about listening. */
export function Speakers({
  itemId,
  speech,
  stacked = false,
}: {
  itemId: ItemId;
  speech: Speech;
  stacked?: boolean;
}) {
  return (
    <div>
      <div className={cx('flex gap-3.5', stacked ? 'flex-col items-start' : 'items-end justify-center')}>
        <Speaker itemId={itemId} speech={speech} size="large" />
        <Speaker itemId={itemId} speech={speech} size="medium" slow />
      </div>
      <SpeakerHint speech={speech} className={stacked ? 'max-w-40' : 'text-center'} />
    </div>
  );
}

/** Whether to offer a speaker for this line at all. */
export const useCanHear = (id: ItemId) => useSound().canHear(id);
