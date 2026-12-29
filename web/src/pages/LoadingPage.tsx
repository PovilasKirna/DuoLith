import { Stork } from '@/ui/Stork';

/** Fades in after a moment, so a quick load doesn't flash. */
export function LoadingPage() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 text-muted transition-opacity delay-300 duration-300 starting:opacity-0">
      <Stork size={140} />
      <p role="status" className="text-lg font-semibold">
        Loading
      </p>
    </main>
  );
}
