import { cn } from '@/lib/cn';
import { Stork } from '@/ui/Stork';

/** Fades in after a moment, so a quick load doesn't flash. As a `div` it fills the space next to the tabs. */
export function LoadingPage({ as: Root = 'main' }: { as?: 'main' | 'div' }) {
  return (
    <Root
      className={cn(
        Root === 'main' ? 'min-h-dvh' : 'flex-1',
        'grid place-content-center justify-items-center gap-4 text-muted transition-opacity delay-300 duration-300 starting:opacity-0',
      )}
    >
      <Stork size={140} />
      <p role="status" className="text-lg font-semibold">
        Loading
      </p>
    </Root>
  );
}
