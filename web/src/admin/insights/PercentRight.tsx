/** Such as "62%" with a bar. */
export const PercentRight = ({ percent }: { percent: number }) => (
  <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 tabular-nums">
    <span className="w-10">{percent}%</span>
    <span aria-hidden="true" className="block h-2 w-17 overflow-hidden rounded-full bg-line">
      <span className="block h-full bg-pick-line" style={{ width: `${percent}%` }} />
    </span>
  </span>
);
