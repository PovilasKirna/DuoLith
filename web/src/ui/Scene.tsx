import { Picture } from './Picture';

/** Someone who does something, and a smaller someone it's done to. The words next to it say the same. */
export function Scene({ who, whom }: { who: string; whom: string }) {
  return (
    <span className="flex items-center justify-center gap-3.5">
      <Picture itemId={who} className="size-21 short:size-16 tiny:size-13" />
      <svg
        aria-hidden="true"
        viewBox="0 0 44 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-6 w-11 shrink-0 text-muted"
      >
        <path d="M3 12h36M31 4l8 8-8 8" />
      </svg>
      <Picture itemId={whom} className="size-15 short:size-12 tiny:size-10" />
    </span>
  );
}
