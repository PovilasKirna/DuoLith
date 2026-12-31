/** The two hands as the ends of lines, from 12 round to the right. */
const point = (turn: number, length: number) =>
  `${50 + length * Math.sin(turn * 2 * Math.PI)} ${50 - length * Math.cos(turn * 2 * Math.PI)}`;

/** A clock with hands, for a time such as "3:30". A screen reader reads the time. */
function Clock({ time, className }: { time: string; className?: string }) {
  const [hour = 0, minutes = 0] = time.split(':').map(Number);
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        className={className}
      >
        <circle cx="50" cy="50" r="45" strokeWidth="5" className="fill-panel" />
        {[...Array(12).keys()].map((n) => (
          <path key={n} d={`M${point(n / 12, 37)}L${point(n / 12, n % 3 ? 37 : 33)}`} strokeWidth="3" />
        ))}
        <path d={`M50 50L${point((hour + minutes / 60) / 12, 20)}`} strokeWidth="7" />
        <path d={`M50 50L${point(minutes / 60, 31)}`} strokeWidth="4.5" />
      </svg>
      <span className="sr-only">{time}</span>
    </>
  );
}

export const isTime = (shows: string) => shows.includes(':');

/** What a number means: a clock for a time, and digits for a price or a number alone. */
export function Shown({ shows, className }: { shows: string; className?: string }) {
  return isTime(shows) ? <Clock time={shows} className={className} /> : shows;
}
