import { type ReactNode, useId } from 'react';

/*
 * The land below the sky of Sky.tsx: a forest along the hill, a field of wheat, and poppies and cornflowers between the
 * ears in front. Everything of one colour is one shape where that works, because the picture is in the HTML of the page.
 */

type Point = [x: number, y: number];
/** Bézier curves, each from where the last one ended: two points that pull at it, and its end. */
type Curve = { from: Point; curves: [Point, Point, Point][] };
type Land = {
  hill: Curve;
  /** How high a tree gets. */
  tree: number;
  wheat: Curve;
  /** Where the ears in front stand, and how large they are. */
  ears: { y: number; scale: number };
  bales: { at: Point; scale: number }[];
};

/* Each line ends as high as it starts and is level there, so the land can go on next to itself. */
const TALL: Land = {
  hill: {
    from: [0, 556],
    // biome-ignore format: a curve on each line
    curves: [
      [[130, 556], [260, 560], [400, 594]],
      [[540, 628], [700, 604], [820, 568]],
      [[940, 532], [1150, 556], [1280, 556]],
    ],
  },
  tree: 46,
  wheat: {
    from: [0, 645],
    // biome-ignore format: a curve on each line
    curves: [
      [[150, 645], [330, 636], [500, 660]],
      [[670, 684], [830, 658], [970, 640]],
      [[1110, 622], [1160, 645], [1280, 645]],
    ],
  },
  ears: { y: 744, scale: 1 },
  bales: [
    { at: [36, 688], scale: 1.1 },
    { at: [560, 700], scale: 1.15 },
    { at: [1196, 674], scale: 1.25 },
  ],
};
const LOW: Land = {
  hill: {
    from: [0, 344],
    // biome-ignore format: a curve on each line
    curves: [
      [[130, 344], [260, 344], [400, 368]],
      [[540, 392], [700, 374], [820, 348]],
      [[940, 322], [1150, 344], [1280, 344]],
    ],
  },
  tree: 40,
  wheat: {
    from: [0, 372],
    // biome-ignore format: a curve on each line
    curves: [
      [[150, 372], [330, 368], [500, 384]],
      [[670, 400], [830, 384], [970, 372]],
      [[1110, 360], [1160, 372], [1280, 372]],
    ],
  },
  ears: { y: 417, scale: 0.55 },
  bales: [
    { at: [28, 394], scale: 0.75 },
    { at: [700, 408], scale: 0.75 },
    { at: [1236, 386], scale: 0.8 },
  ],
};

const round = (n: number) => Math.round(n * 10) / 10;

/** From 0 to 1. It looks like chance, and is the same each time: the build and the browser have to draw one picture. */
const vary = (n: number) => (n * 0.618) % 1;

const line = ({ from, curves }: Curve) => `M${from}${curves.map((curve) => `C${curve.join(' ')}`).join('')}`;

/** Points from the left end to the right end, as many as asked for in each curve. */
function along({ from, curves }: Curve, count: number): Point[] {
  return curves.flatMap(([a, b, end], i) => {
    const start = curves[i - 1]?.[2] ?? from;
    return Array.from({ length: count }, (_, n): Point => {
      const t = n / count;
      const u = 1 - t;
      const on = (axis: 0 | 1) =>
        round(u ** 3 * start[axis] + 3 * t * u * u * a[axis] + 3 * t * t * u * b[axis] + t ** 3 * end[axis]);
      return [on(0), on(1)];
    });
  });
}

/** Three tiers, each wider than the one above it. It goes a little into the ground, which may slope. */
export function spruce([x, y]: Point, height: number) {
  const w = height / 4;
  const [a, b, c] = [round(0.55 * w), round(0.45 * w), round(0.5 * w)];
  const [top, middle, low] = [round(0.36 * height), round(0.3 * height), round(0.34 * height + 7)];
  const [inner, lower] = [round(0.2 * w), round(0.22 * w)];
  const foot = round(2 * (a + b + c - inner - lower));
  return `M${x} ${round(y - height)}l${a} ${top}h-${inner}l${b} ${middle}h-${lower}l${c} ${low}h-${foot}l${c}-${low}h-${lower}l${b}-${middle}h-${inner}z`;
}

/** A hill with spruces in two rows along it, and a birch here and there in front of them. */
export function Forest({ low }: { low: boolean }) {
  const { hill, tree } = low ? LOW : TALL;
  const size = (n: number) => round(tree * (0.76 + 0.08 * Math.floor(vary(n) * 5)));
  const front = along(hill, 26).map((at, n) => ({ at, n, isBirch: n % 7 === 3 }));
  const spruces = (row: typeof front) => row.map(({ at, n }) => spruce(at, size(n))).join('');
  return (
    <>
      <path
        d={along(hill, 35)
          .map((at, n) => spruce(at, round(size(n + 3) * 1.1)))
          .join('')}
        className="fill-[#8fc7a0] dark:fill-[#22365a]"
      />
      <path
        d={spruces(front.filter(({ n, isBirch }) => !isBirch && n % 3 === 0))}
        className="fill-[#3f8653] dark:fill-[#152e3a]"
      />
      <path
        d={spruces(front.filter(({ n, isBirch }) => !isBirch && n % 3 > 0))}
        className="fill-[#4e9c63] dark:fill-[#1c3a48]"
      />
      {front
        .filter(({ isBirch }) => isBirch)
        .map(({ at: [x, y] }) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${tree / 46})`}>
            <path d="M-1.6 6v-34h3.2v34z" className="fill-[#f5efe6] dark:fill-[#a9b0c4]" />
            <path d="M-1.6-9h2M-.2-16h1.8" className="stroke-[#4b4a5c] dark:stroke-[#3a3f5c]" />
            <path
              d="M0-45c9 0 12 14 9 21-3 6-15 6-18 0-3-7 0-21 9-21z"
              className="fill-[#8ccb74] dark:fill-[#35606a]"
            />
          </g>
        ))}
      {/* Wider at the top, to cover the feet of the trees at both ends. */}
      <path
        d={`${line(hill)}h20v12h-20V800H0V${hill.from[1] + 12}h-20v-12z`}
        className="fill-[#b5dd9f] dark:fill-[#2f4f5c]"
      />
    </>
  );
}

const Bale = ({ at, scale }: Land['bales'][number]) => (
  <g transform={`translate(${at}) scale(${scale})`}>
    <path d="M0-24h26a12 12 0 0 1 0 24H0z" className="fill-[#c8963a] dark:fill-[#5e583f]" />
    <circle cy="-12" r="12" className="fill-[#e3b553] dark:fill-[#a3965f]" />
    <path
      d="M-7-12a7 7 0 1 0 7-7M-3-12a3 3 0 1 0 3-3"
      fill="none"
      strokeWidth="1.6"
      className="stroke-[#c8963a] dark:stroke-[#5e583f]"
    />
  </g>
);

/** What is in it, and the same again on both sides, for a window that is wider than the picture. */
export function Endless({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <>
      <use href={`#${id}`} x="-1280" />
      <use href={`#${id}`} x="1280" />
      <g id={id}>{children}</g>
    </>
  );
}

/** The field behind the ears, with its rows and bales. */
export function Wheat({ low }: { low: boolean }) {
  const land = low ? LOW : TALL;
  const wheat = line(land.wheat);
  return (
    <>
      <path d={`${wheat}V800H0z`} className="fill-[#f6db8c] dark:fill-[#77704f]" />
      <g fill="none" className="stroke-[#ebc566] dark:stroke-[#958a57]">
        {Array.from({ length: low ? 6 : 13 }, (_, n) => 9 * (n + 1)).map((down) => (
          <path
            key={down}
            d={wheat}
            transform={`translate(0 ${down})`}
            strokeWidth={round(1.6 + down / 40)}
            strokeDasharray={`${round(14 + down / 3)} ${round(5 + down / 12)}`}
            strokeDashoffset={down * 7}
          />
        ))}
      </g>
      {land.bales.map((bale) => (
        <Bale key={bale.at[0]} {...bale} />
      ))}
    </>
  );
}

/** As wide as one piece of the ears. The same piece stands next to itself until the field is full. */
const PIECE = 320;
const EARS = Array.from({ length: 30 }, (_, n) => ({
  n,
  x: round((n * PIECE) / 30 + vary(n) * 4),
  top: -round(30 + Math.floor(vary(n * 3) * 4) * 4.5),
  lean: round(vary(n * 5) * 8 - 3),
}));
/** From the tip down: one grain, and then four pairs. */
const GRAINS = `q-2.7-3.8 0-7.2q2.7 3.4 0 7.2${'m0 4.3q-4.6-1.9-3.4-6.5 3.8 1.1 3.4 6.5-.4-5.3 3.4-6.5 1.1 4.6-3.4 6.5'.repeat(4)}`;

/** The wheat in front comes in parts, which the wind moves apart from each other. */
export const EAR_PARTS = [0, 1, 2];

export function Ears({ low, part }: { low: boolean; part: number }) {
  const { y, scale } = (low ? LOW : TALL).ears;
  const id = useId();
  const ears = EARS.filter(({ n }) => n % EAR_PARTS.length === part);
  const pieces = Array.from({ length: Math.ceil(1280 / PIECE / scale) }, (_, n) => n * PIECE);
  return (
    <g transform={`translate(0 ${y}) scale(${scale})`}>
      <g id={id}>
        <path
          d={ears
            .map(({ x, top, lean }) => `M${x} 40V0q0 ${round(top * 0.4)} ${lean} ${round(top + 12)}`)
            .join('')}
          fill="none"
          strokeWidth="1.9"
          className="stroke-[#d9a53a] dark:stroke-[#8e824f]"
        />
        <path
          d={ears.map(({ x, top, lean }) => `M${round(x + lean)} ${round(top + 2)}${GRAINS}`).join('')}
          className={part ? 'fill-[#e9bc50] dark:fill-[#ad9d62]' : 'fill-[#d9a53a] dark:fill-[#8e824f]'}
        />
      </g>
      {pieces.slice(1).map((x) => (
        <use key={x} href={`#${id}`} x={x} />
      ))}
    </g>
  );
}

/** Poppies and cornflowers, in small groups of which the same three come back. */
export function Flowers({ low }: { low: boolean }) {
  const { y, scale } = (low ? LOW : TALL).ears;
  const id = useId();
  const places = [74, 318, 560, 690, 806, 1010, 1196];
  return (
    <>
      <defs>
        <g id={`${id}0`}>
          <Flower is={Poppy} at={[0, -36]} lean={-8} />
          <Flower is={Poppy} at={[23, -23]} lean={9} />
          <Flower is={Cornflower} at={[45, -34]} lean={6} />
        </g>
        <g id={`${id}1`}>
          <Flower is={Cornflower} at={[0, -23]} lean={-7} />
          <Flower is={Poppy} at={[21, -37]} lean={5} />
          <Flower is={Cornflower} at={[43, -27]} lean={9} />
        </g>
        <g id={`${id}2`}>
          <Flower is={Cornflower} at={[0, -34]} lean={-6} />
          <Flower is={Cornflower} at={[19, -21]} lean={4} />
          <Flower is={Poppy} at={[42, -32]} lean={8} />
        </g>
      </defs>
      {places.map((x, n) => (
        <use key={x} href={`#${id}${n % 3}`} transform={`translate(${x} ${y}) scale(${scale})`} />
      ))}
    </>
  );
}

/** @param at Its head. The stem goes down from there. */
function Flower({ is: Head, at: [x, y], lean }: { is: () => ReactNode; at: Point; lean: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M${-lean / 2} 80Q${-lean * 0.6} 25 0 0`}
        fill="none"
        strokeWidth="2"
        className="stroke-[#5e9a4a] dark:stroke-[#4c6650]"
      />
      <path
        d="M0 24q5-11 14-11-2 9-14 11z"
        transform={`translate(${round(-lean * 0.35)})`}
        className="fill-[#5e9a4a] dark:fill-[#4c6650]"
      />
      <g transform={`rotate(${lean})`}>
        <Head />
      </g>
    </g>
  );
}

/** Four broad petals round a dark middle. */
const Poppy = () => (
  <>
    <path
      d="M0 1C-7 4-11-1-10-5-9-9-3-9 0-1 3-9 9-9 10-5 11-1 7 4 0 1z"
      className="fill-[#c9301f] dark:fill-[#70303f]"
    />
    <path
      d="M0 0C-8-2-8-11-3-11.5-1-11.7 1-11.7 3-11.5 8-11 8-2 0 0z"
      className="fill-[#e5402f] dark:fill-[#8a3a45]"
    />
    <path d="M0-3C-8-2-8 6-3 7-1 7.4 1 7.4 3 7 8 6 8-2 0-3z" className="fill-[#f0553f] dark:fill-[#9c4650]" />
    <ellipse cy="-2" rx="2.6" ry="2.3" className="fill-[#2b2630] dark:fill-[#1f1c2c]" />
  </>
);

/** Eight petals with a notch, as one shape. */
function ring(turn: number) {
  const petal: [angle: number, length: number][] = [
    [-20, 9],
    [-10, 7.7],
    [0, 10.5],
    [10, 7.7],
    [20, 9],
    [22.5, 3],
  ];
  const points = Array.from({ length: 8 }, (_, n) =>
    petal.map(([angle, length]) => {
      const a = ((turn + n * 45 + angle) * Math.PI) / 180;
      return `${round(length * Math.sin(a))} ${round(-length * Math.cos(a))}`;
    }),
  );
  return `M${points.flat().join('L')}z`;
}

/** Two rings of petals. */
const Cornflower = () => (
  <>
    <path d={ring(22.5)} className="fill-[#2f57b5] dark:fill-[#3a4f92]" />
    <path d={ring(0)} className="fill-[#4c78dc] dark:fill-[#5468b0]" />
    <circle r="3" className="fill-[#4b3a8c] dark:fill-[#332c66]" />
  </>
);
