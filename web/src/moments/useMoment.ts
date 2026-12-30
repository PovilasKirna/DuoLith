import { createContext, useContext } from 'react';
import type { Topic } from '@/types';

/** Something that fills the screen for a second or two, right after a tap. When each one comes: docs/design/guidelines.md. */
export type Moment =
  /** A step has turned to gold. */
  | { kind: 'gold' }
  /** The hard lesson starts. `from` is the middle of the button, in the window. */
  | { kind: 'hard'; from: { x: number; y: number } }
  /** The first mistake of a hard lesson. */
  | { kind: 'lost' }
  /** Five right answers in a row. */
  | { kind: 'five' }
  /** The last step of a section is done. `next` is where the path goes on, unless the level is finished. */
  | { kind: 'section'; level: number; done: Topic; next: Topic | null };

/**
 * Shows a moment over the page, and calls `then` behind it to bring the next page. The moment only leaves once what
 * `then` returns is ready. A tap leaves out the rest.
 */
export type ShowMoment = (moment: Moment, then: () => unknown) => void;

/** Without the provider there are no moments: the next page comes at once. */
export const MomentContext = createContext<ShowMoment>((_, then) => void then());

export const useMoment = () => useContext(MomentContext);
