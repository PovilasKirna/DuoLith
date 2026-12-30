import { encode } from 'uqr';
import { cn } from '@/lib/cn';

/** Dark on white in both themes, with an empty edge, because cameras need that. */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const { data, size } = encode(text, { border: 4 });
  const path = data
    .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={cn('rounded-2xl bg-white text-black', className)}
    >
      <path fill="currentColor" d={path} />
    </svg>
  );
}
