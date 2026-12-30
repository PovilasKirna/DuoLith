/** The gold medal, for inside an SVG. */
export function Medal({ x, y, radius }: { x: number; y: number; radius: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${radius / 12})`}>
      <circle r="12" className="fill-amber-edge" />
      <circle r="10.1" className="fill-amber" />
      <path
        d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z"
        transform="scale(.72) translate(-12 -12)"
        className="fill-on-amber"
      />
    </g>
  );
}
