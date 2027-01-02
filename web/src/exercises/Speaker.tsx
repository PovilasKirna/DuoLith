import { motion } from 'motion/react';
import { useSound } from '@/app/services';
import { cn } from '@/lib/cn';
import type { ItemId } from '@/types';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import type { Speech } from './speech';

/** The ring of the large one stays clear of the slow speaker next to it, and of the hint under it. */
const sizes = {
  small: { button: 'icon', icon: 24, ring: 1.4 },
  medium: { button: 'icon-lg', icon: 30, ring: 1.4 },
  large: { button: 'icon-xl', icon: 60, ring: 1.2 },
} as const;

type Props = {
  itemId: ItemId;
  speech: Speech;
  size?: keyof typeof sizes;
  slow?: boolean;
  /** When “Listen” doesn't say enough. */
  label?: string;
};

export function Speaker({ itemId, speech, size = 'small', slow = false, label }: Props) {
  const { button, icon, ring } = sizes[size];
  return (
    <Button
      variant="info"
      size={button}
      aria-label={label ?? (slow ? 'Listen slowly' : 'Listen')}
      onClick={() => speech.say(itemId, { slow })}
    >
      {!slow && speech.plays > 0 && (
        <motion.span
          key={speech.plays}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] border-4 border-baltic"
          initial={{ opacity: 0.5, scale: 1 }}
          animate={{ opacity: 0, scale: ring }}
          transition={{ duration: 0.5, ease: 'easeOut', repeat: 1 }}
        />
      )}
      <Icon name={slow ? 'slow' : 'vol'} size={icon} weight={size === 'large' ? 2 : 2.4} />
    </Button>
  );
}

/** Tells the learner to start the sound, when it didn't start by itself. */
export function SpeakerHint({ speech, className }: { speech: Speech; className?: string }) {
  const show = speech.state === 'refused' || speech.state === 'repeat';
  return (
    <div role="status" className={cn('text-base text-muted', className)}>
      {show && <p className="pt-3 keyboard:pt-0 keyboard:pl-3">Tap the speaker to listen</p>}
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
    // Above a keyboard, there's no room for the hint under the speakers.
    <div className="keyboard:flex keyboard:items-center">
      <div
        className={cn(
          'flex gap-[14px]',
          stacked
            ? 'flex-col items-start tiny:flex-row tiny:items-end keyboard:flex-row keyboard:items-end'
            : 'items-end justify-center',
        )}
      >
        <Speaker itemId={itemId} speech={speech} size="large" />
        <Speaker itemId={itemId} speech={speech} size="medium" slow />
      </div>
      <SpeakerHint speech={speech} className={stacked ? 'max-w-40' : 'text-center'} />
    </div>
  );
}

/** Whether to offer a speaker for this line at all. */
export const useCanHear = (id: ItemId) => useSound().canHear(id);
