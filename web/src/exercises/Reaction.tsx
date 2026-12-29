import { motion } from 'motion/react';
import type { ReactNode } from 'react';

const moves = {
  none: {},
  right: { scale: [1, 1.05, 1] },
  wrong: { x: [0, -6, 6, -4, 0] },
};
export type ReactionKind = keyof typeof moves;

/** A small pop when its content turns out right, and a shake when it's wrong. */
export function Reaction({
  kind,
  className,
  children,
}: {
  kind: ReactionKind;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div className={className} animate={moves[kind]} transition={{ duration: 0.24 }}>
      {children}
    </motion.div>
  );
}
