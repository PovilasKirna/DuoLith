import type { ReactNode } from 'react';
import { Stork, type StorkMood } from './Stork';

/** The stork with a speech bubble beside it. */
export function Bubble({ mood = 'idle', children }: { mood?: StorkMood; children: ReactNode }) {
  return (
    <div className="flex items-end gap-1.5">
      <Stork mood={mood} size={118} />
      <div className="mb-11 flex min-w-0 flex-1 items-center gap-3 rounded-[18px] border-2 border-line px-4 py-3.5 text-xl font-medium leading-snug">
        {children}
      </div>
    </div>
  );
}
