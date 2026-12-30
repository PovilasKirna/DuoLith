import type { ReactNode } from 'react';
import { type Moves, STAGE, u, type View } from './moves';
import type { Moment } from './useMoment';

type MomentOf<Kind> = Extract<Moment, { kind: Kind }>;

export type Scene<Kind extends Moment['kind']> = {
  /** In milliseconds, from the tap until it's gone. */
  length: number;
  /** When it starts to go. The next page comes behind it just before that. */
  leaves: number;
  /** For screen readers: the words in the picture. */
  says: (moment: MomentOf<Kind>) => string;
  /** Without its moves it's the picture for people who asked for less motion. */
  Picture: (props: { moment: MomentOf<Kind> }) => ReactNode;
  moves: (view: View, moment: MomentOf<Kind>) => Moves;
  /** Called when the next page is behind it. */
  onLeave?: (layer: HTMLElement) => void;
};

/** The middle of the screen, in which `at` places things. They can stick out. */
export function Stage({ children }: { children: ReactNode }) {
  return (
    <div
      className="absolute top-1/2 left-1/2 -translate-1/2"
      style={{ width: u(STAGE.width), height: u(STAGE.height) }}
    >
      {children}
    </div>
  );
}
