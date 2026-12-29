import { Link } from '@tanstack/react-router';
import { buttonClass } from '@/ui/Button';

/** Holds the place of a page that is still being built. */
export function StandIn({ name }: { name: string }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-content-center gap-6 p-6 text-center">
      <h1 className="text-2xl font-bold">{name}</h1>
      <Link to="/learn/$level" params={{ level: 1 }} className={buttonClass('plain')}>
        Go to Learn
      </Link>
    </main>
  );
}
