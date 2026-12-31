import { cn } from '@/lib/cn';
import type { Word } from '@/types';
import { hasPicture, Picture } from '@/ui/Picture';

/** The drawing of a word, or its first letter when it has none. */
export function WordPicture({ word, size = 'small' }: { word: Word; size?: 'small' | 'large' }) {
  const [box, picture] =
    size === 'large'
      ? ['size-29 rounded-4xl text-5xl', 'size-22']
      : ['size-[58px] rounded-2xl text-2xl', 'size-11'];
  return (
    <span
      aria-hidden="true"
      className={cn('grid flex-none place-items-center bg-soft font-bold text-muted', box)}
    >
      {hasPicture(word.id) ? <Picture itemId={word.id} className={picture} /> : word.lt[0]?.toUpperCase()}
    </span>
  );
}
