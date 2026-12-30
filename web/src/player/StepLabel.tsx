import { cn } from '@/lib/cn';

/** Says why this step is here: a word's first time, or another try at a missed one. */
export function StepLabel({ repeat, isNew }: { repeat: boolean; isNew: boolean }) {
  if (!repeat && !isNew) return null;
  return (
    <p
      className={cn(
        'flex items-center gap-2 text-base font-bold leading-tight',
        repeat ? 'text-sun-ink' : 'text-level-1 dark:text-ink',
      )}
    >
      <span aria-hidden="true" className={cn('size-3 rounded', repeat ? 'bg-amber' : 'bg-level-1')} />
      {repeat ? 'One you missed' : 'New word'}
    </p>
  );
}
