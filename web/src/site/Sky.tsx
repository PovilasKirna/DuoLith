import { type CSSProperties, type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';
import { Stork, type StorkMood } from '@/ui/Stork';
import { EAR_PARTS, Ears, Endless, Flowers, Forest, spruce, Wheat } from './Fields';

/*
 * The picture at the top of the front page and of the guides: a day in light mode, and a night in dark mode. What moves
 * is in sky.css, and it stays still for people who ask for less movement.
 */

const CLOUD = 'M0 46a22 22 0 0 1 24-22 30 30 0 0 1 56 4 20 20 0 0 1 4 40H18A20 20 0 0 1 0 46z';
const SPARK = 'M0-9Q1.5-1.5 9 0 1.5 1.5 0 9-1.5 1.5-9 0-1.5-1.5 0-9z';

/** The seven stars that are easiest to find, and some without a name. */
const PLOUGH = [
  [0, 12],
  [34, 0],
  [60, 16],
  [92, 26],
  [98, 58],
  [146, 62],
  [156, 24],
];
const SMALL = [
  [40, 60],
  [118, 128],
  [338, 98],
  [470, 52],
  [28, 250],
  [560, 214],
  [618, 300],
  [652, 92],
  [1040, 66],
  [1246, 214],
  [1216, 330],
  [1252, 452],
  [24, 440],
];
/** At the edges, because there the words fill the rest. */
const SMALL_ON_PHONES = [
  [508, 60],
  [771, 110],
  [771, 250],
  [508, 300],
  [771, 400],
  [508, 430],
];

const later = (seconds: number): CSSProperties => ({ animationDelay: `-${seconds}s` });

/** For a box with little room: the land is lower, and everything on it is smaller. */
type Size = { low?: boolean };

const behind = 'absolute inset-x-0 -top-60 bottom-0 -z-10 overflow-hidden';

/** It lies behind a box that is `relative isolate`, and behind the header above that. `Field` goes in the same box. */
export function Sky({ low = false }: Size) {
  return (
    <div className={cn(behind, 'bg-sky dark:bg-linear-to-b dark:from-sky dark:from-40% dark:to-[#34427f]')}>
      <Layer low={low}>
        <g transform="translate(0 -70)" className="hidden md:dark:block">
          <Dots at={SMALL} />
          <g transform="translate(690 92)" fill="#fff1d1">
            {PLOUGH.map(([x, y], n) => (
              <circle key={x} cx={x} cy={y} r="3.2" className="twinkle" style={later(n * 0.7)} />
            ))}
          </g>
          <g fill="#fff1d1">
            {[...(low ? [] : [[600, 196]]), [1236, 130], [56, 330]].map(([x, y], n) => (
              <g key={x} transform={`translate(${x} ${y})`}>
                <path d={SPARK} className="twinkle" style={later(n * 1.5)} />
              </g>
            ))}
          </g>
        </g>
        <g transform={low ? 'translate(0 -40)' : undefined} className="hidden max-md:dark:block">
          <Dots at={SMALL_ON_PHONES} />
        </g>
      </Layer>
      {/* The clouds and the land keep their size in a wide window, where the trees would otherwise stand behind the words. */}
      <Layer low={low} className="xl:w-7xl">
        <g fill="#fff" className="hidden md:block dark:hidden">
          <path transform={low ? 'translate(850 70)' : 'translate(580 100) scale(1.1)'} d={CLOUD} />
          <path transform={low ? 'translate(1170 130) scale(.9)' : 'translate(1185 112)'} d={CLOUD} />
        </g>
      </Layer>
      <Layer low={low} className="xl:w-7xl">
        <Endless>
          <Forest low={low} />
        </Endless>
      </Layer>
    </div>
  );
}

/** The wheat in front of the sky. What stands on the hill goes between the two, with `-z-10`. */
export function Field({ low = false }: Size) {
  // On a phone, the exercise covers all but the last bit of the front page's land.
  const front = cn('origin-bottom xl:w-7xl', !low && 'max-md:scale-75');
  return (
    <div className={cn(behind, 'pointer-events-none')}>
      <Layer low={low} className="xl:w-7xl">
        <Endless>
          <Wheat low={low} />
        </Endless>
      </Layer>
      {EAR_PARTS.map((part) => (
        <Layer key={part} low={low} className={cn(front, 'sway')} style={later(part * 1.7)}>
          <Endless>
            <Ears low={low} part={part} />
          </Endless>
        </Layer>
      ))}
      <Layer low={low} className={front}>
        <Endless>
          <Flowers low={low} />
        </Endless>
      </Layer>
    </div>
  );
}

/** Every moving thing has a layer of its own, or a browser draws all trees again for each star that twinkles. */
const Layer = ({
  low,
  className,
  ...rest
}: {
  low: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) => (
  <svg
    aria-hidden="true"
    viewBox={low ? '0 0 1280 420' : '0 0 1280 760'}
    preserveAspectRatio="xMidYMax slice"
    className={cn(
      'absolute inset-x-0 top-60 mx-auto h-[calc(100%-15rem)] w-full overflow-visible',
      className,
    )}
    {...rest}
  />
);

const Dots = ({ at }: { at: number[][] }) => (
  <g fill="#fff" opacity=".65">
    {at.map(([x, y], n) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r={1.2 + (n % 3) * 0.25} />
    ))}
  </g>
);

/** Only at night. */
export const Moon = ({ className }: { className: string }) => (
  <svg
    aria-hidden="true"
    viewBox="-80 -80 160 160"
    className={cn('pointer-events-none absolute hidden dark:block', className)}
  >
    <g fill="#fff1d1">
      <circle r="78" opacity=".07" />
      <circle r="58" opacity=".09" />
      <circle r="40" />
    </g>
    <g fill="#ebd9b0">
      <circle cx="-13" cy="-10" r="9" />
      <circle cx="13" cy="8" r="12" />
      <circle cx="-12" cy="19" r="5" />
      <circle cx="14" cy="-20" r="4.5" />
    </g>
  </svg>
);

/**
 * A wooden farmhouse with two horses crossed on each end of its roof, as in Lithuania. At night, somebody
 * inside turns the lights on and off.
 *
 * @param mound A hill of its own with some trees, for a house above the land. It goes down behind the field.
 */
export function House({ className, mound = false }: { className?: string; mound?: boolean }) {
  const ground = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 170 104"
      className={cn('pointer-events-none overflow-visible', className)}
    >
      <clipPath id={ground}>
        {/* Grass stands in front of the walls. */}
        <path d="M-60-60V86h74l2-5 2 4 3-6 2 5 3-3 2 4c18 1 40 2 58 2h26c12 0 14-1 22-2l2-4 3 3 3-6 2 5 3-4 2 5h90V-60z" />
      </clipPath>
      {mound && <Mound />}
      {[0, 2.3, 4.6].map((seconds) => (
        <circle
          key={seconds}
          cx="118"
          cy="-2"
          r="6"
          fill="#aeb6da"
          className="smoke hidden dark:block"
          style={later(seconds)}
        />
      ))}
      <g clipPath={`url(#${ground})`}>
        <path d="M111 4h14v24h-14z" className="fill-[#b5624c] dark:fill-[#8c4a3a]" />
        <path d="M109 2h18v5h-18z" className="fill-[#c97862] dark:fill-[#a55a47]" />
        <path d="M12 46h146v44H12z" className="fill-[#c78a55] dark:fill-[#7c4e33]" />
        <path
          d="M12 56.5h146M12 67.5h146M12 78.5h146"
          strokeWidth="2"
          className="stroke-[#a56c3f] dark:stroke-[#633c27]"
        />
        <path d="M24 13h122l22 36H2z" className="fill-[#a8523c] dark:fill-[#4a3a48]" />
        <path d="M2 49l3-5h160l3 5z" className="fill-[#86402f] dark:fill-[#37293a]" />
        <path
          d="M31 22L20 6l-5 2M19 22L30 6l5 2M151 22L140 6l-5 2M139 22l11-16 5 2"
          fill="none"
          className="stroke-[#8a5a34] dark:stroke-[#9a6a45]"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M92 56h19v34H92z" className="fill-[#3e93bc] dark:fill-[#3f86a6]" />
        <path d="M95.5 60h12v11h-12zM95.5 75h12v11h-12z" className="fill-[#2c779c] dark:fill-[#2f6a86]" />
        <circle cx="107" cy="73" r="1.5" fill="#ede6da" />
        <Window x={28} lamp="lamp-kitchen" />
        <Window x={60} lamp="lamp-bedroom" />
        <Window x={126} lamp="lamp-hall" />
      </g>
      <path d="M93 86h17c2 6 12 10 22 18H88c4-7 6-12 5-18z" className="fill-[#e6d3a0] dark:fill-[#4a6c74]" />
    </svg>
  );
}

const trees = (...all: [x: number, height: number][]) =>
  all.map(([x, height]) => spruce([x, 89], height)).join('');

/** To the right it goes on past the edge of a phone. A wider window shows how it comes down to the land. */
const Mound = () => (
  <>
    <path
      d={trees([-8, 70], [12, 84], [150, 86], [170, 72], [190, 60])}
      className="fill-[#3f8653] dark:fill-[#152e3a]"
    />
    <path d={trees([2, 58], [160, 66], [182, 50])} className="fill-[#4e9c63] dark:fill-[#1c3a48]" />
    <path
      d="M-46 106C-20 98-6 84 14 83h144c66 0 118 12 168 52 98 78 160 230 370 250v500H-46z"
      className="fill-[#b5dd9f] dark:fill-[#2f4f5c]"
    />
  </>
);

const Window = ({ x, lamp }: { x: number; lamp: string }) => (
  <g transform={`translate(${x} 57)`}>
    <path d="M-8-1h6.5v22H-8zM19.5-1H26v22h-6.5z" className="fill-[#3e93bc] dark:fill-[#3f86a6]" />
    <path d="M0 0h18v20H0z" fill="#1e2547" />
    <g className={cn(lamp, 'hidden dark:block')} fill="#ffcf6b">
      <circle cx="9" cy="10" r="24" opacity=".16" />
      <path d="M0 0h18v20H0z" />
    </g>
    <path d="M9 0v20M0 9h18M0 0h18v20H0z" fill="none" stroke="#ede6da" strokeWidth="2.2" />
  </g>
);

/** @param pole What the nest stands on. Without one, it stands on whatever is below it. */
export function OnNest({ mood, pole = false }: { mood?: StorkMood; pole?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="60 60 264 274"
      className="relative -ml-1.5 w-[clamp(120px,45vw,190px)] flex-none overflow-visible"
    >
      {pole && <Pole />}
      <g transform="translate(84 76)">
        <Stork size={218} shadow={false} mood={mood} />
      </g>
      <path d="M116 310c8 34 152 34 160 0z" fill="#8A5F3C" />
      <path
        d="M108 306l60 20M284 306l-64 22M126 322l80-8M270 320l-90-8"
        fill="none"
        stroke="#5E3D27"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Its end is cut as if grass stood in front of it. */
const Pole = () => (
  <>
    <path d="M187 320h18v84l-3-7-4 10-4-11-4 8-3-5z" fill="#7a5236" />
    <path d="M199 320h6v84l-3-7-3 8z" fill="#5e3d27" />
  </>
);
