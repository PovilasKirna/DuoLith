import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { u } from './moves';

/** A step as it looks on the path: a round button on its edge. Set --node-edge. */
export function Oval({
  width,
  className,
  children,
}: {
  width: number;
  className: string;
  children?: ReactNode;
}) {
  return (
    <span
      className={cn('grid flex-none place-items-center rounded-[50%] [&>svg]:size-[47%]', className)}
      style={{ width: u(width), height: u(width * 0.9), boxShadow: `0 ${u(width * 0.1)} 0 var(--node-edge)` }}
    >
      {children}
    </span>
  );
}

export const golden = 'bg-amber text-on-amber [--node-edge:var(--color-amber-edge)]';
export const green = 'bg-meadow text-white [--node-edge:var(--color-meadow-edge)]';
