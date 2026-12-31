import { cn } from '@/lib/cn';

const COLOURS = ['bg-level-1', 'bg-level-2', 'bg-level-3', 'bg-level-5', 'bg-level-6'];

/** The first letter of a name in a circle. Someone always has the same colour, also with another name. */
export function Initial({ of, name }: { of: string; name: string }) {
  const colour = COLOURS[Number.parseInt(of.slice(-4), 16) % COLOURS.length];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-10 flex-none max-[350px]:hidden place-items-center rounded-full font-bold text-white',
        colour,
      )}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
