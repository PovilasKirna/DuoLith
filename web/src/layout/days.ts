/** A local day as "2026-12-29", the way progress stores it. */
const dayKey = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

const weekday = (style: 'narrow' | 'long') => new Intl.DateTimeFormat('en-GB', { weekday: style });

export type Day = { key: string; initial: string; name: string };

/** Today and the six days before it, oldest first. */
export function lastSevenDays(today = new Date()): Day[] {
  return [6, 5, 4, 3, 2, 1, 0].map((back) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    return {
      key: dayKey(date),
      initial: weekday('narrow').format(date),
      name: back === 0 ? 'Today' : weekday('long').format(date),
    };
  });
}
