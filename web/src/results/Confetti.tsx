import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { cx } from '@/lib/cx';

const colours = ['bg-white', 'bg-brick', 'bg-meadow', 'bg-baltic'];

const newPiece = (_: unknown, i: number) => ({
  id: i,
  colour: colours[i % colours.length],
  left: Math.random() * 100,
  drift: (Math.random() - 0.5) * 160,
  spin: (Math.random() - 0.5) * 1100,
  delay: Math.random() * 0.5,
  seconds: 1.5 + Math.random() * 0.9,
});

/** One short shower of paper over the whole screen. Nothing at all for people who asked for less motion. */
export function Confetti() {
  const still = useReducedMotion();
  const [pieces] = useState(() => Array.from({ length: 32 }, newPiece));
  if (still) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {pieces.map(({ id, colour, left, drift, spin, delay, seconds }) => (
        <motion.span
          key={id}
          className={cx('absolute -top-5 h-4 w-2.5 rounded-[3px]', colour)}
          style={{ left: `${left}%` }}
          initial={{ transform: 'translate(0px, 0vh) rotate(0deg)' }}
          animate={{ transform: `translate(${drift}px, 105vh) rotate(${spin}deg)` }}
          transition={{ duration: seconds, delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}
