import type { ReactNode } from 'react';

/** Says at once why something didn't work, also to a screen reader. */
export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-center leading-snug font-semibold text-wrong-ink">
      {children}
    </p>
  );
}
