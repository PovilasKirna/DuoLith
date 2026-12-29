import { useReducedMotion } from 'motion/react';
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef } from 'react';

export type StorkMood = 'idle' | 'happy' | 'sad';

const BODY = '#F5EFE6';
const SHADE = '#D9D0C3';
const BILL = '#F0532D';
const BILL_SHADE = '#C23A18';
const EYE = '#25242B';

/* The joints, in viewBox units. The neck turns inside the body and the face inside the head, so neither shows a gap. */
const FEET = '120px 248px';
const HIPS = '114px 194px';
const NECK = '138px 140px';
const FACE = '150px 56px';
const BILL_HINGE = '176px 56px';
const EYES = '150px 56px';
const SHOULDER = '108px 134px';

/** How each mood holds the body. The browser eases between them. */
const upright = { body: 'none', neck: 'none', face: 'none', wing: 'none' };
const poses: Record<StorkMood, typeof upright> = {
  idle: upright,
  happy: upright,
  sad: { body: 'translateY(3px)', neck: 'rotate(9deg)', face: 'rotate(11deg)', wing: 'rotate(-8deg)' },
};

const CHANGE_MS = 360;

type Loop = { move: string; seconds: number; frames: Keyframe[] };

/* Different lengths, so that the pattern never seems to repeat. */
const always: Loop[] = [
  {
    move: 'breathe',
    seconds: 3.8,
    frames: [
      { transform: 'none', easing: 'ease-in-out' },
      { transform: 'translateY(-1.5px) scale(1.014, 1.022)', easing: 'ease-in-out' },
      { transform: 'none' },
    ],
  },
  {
    move: 'blink',
    seconds: 9.4,
    frames: [
      { transform: 'none', offset: 0 },
      { transform: 'none', offset: 0.4 },
      { transform: 'scaleY(0.08)', offset: 0.408 },
      { transform: 'none', offset: 0.42 },
      { transform: 'none', offset: 0.93 },
      { transform: 'scaleY(0.08)', offset: 0.938 },
      { transform: 'none', offset: 0.95 },
      { transform: 'none', offset: 1 },
    ],
  },
  {
    move: 'tilt',
    seconds: 13,
    frames: [
      { transform: 'none', offset: 0, easing: 'ease-in-out' },
      { transform: 'none', offset: 0.24, easing: 'ease-in-out' },
      { transform: 'rotate(-9deg)', offset: 0.28 },
      { transform: 'rotate(-9deg)', offset: 0.4, easing: 'ease-in-out' },
      { transform: 'none', offset: 0.45 },
      { transform: 'none', offset: 0.72, easing: 'ease-in-out' },
      { transform: 'rotate(7deg)', offset: 0.76 },
      { transform: 'rotate(7deg)', offset: 0.84, easing: 'ease-in-out' },
      { transform: 'none', offset: 0.89 },
      { transform: 'none', offset: 1 },
    ],
  },
];

/* Two hops with the wing beating, then a rest. */
const whenHappy: Loop[] = [
  {
    move: 'hop',
    seconds: 4.2,
    frames: [
      { transform: 'none', offset: 0, easing: 'ease-in' },
      { transform: 'scale(1.03, 0.95)', offset: 0.03, easing: 'ease-out' },
      { transform: 'translateY(-15px)', offset: 0.09, easing: 'ease-in' },
      { transform: 'scale(1.03, 0.95)', offset: 0.15, easing: 'ease-out' },
      { transform: 'translateY(-10px)', offset: 0.205, easing: 'ease-in' },
      { transform: 'scale(1.02, 0.97)', offset: 0.255, easing: 'ease-out' },
      { transform: 'none', offset: 0.29 },
      { transform: 'none', offset: 1 },
    ],
  },
  {
    move: 'shadow',
    seconds: 4.2,
    frames: [
      { transform: 'none', offset: 0 },
      { transform: 'none', offset: 0.03, easing: 'ease-out' },
      { transform: 'scaleX(0.8)', offset: 0.09, easing: 'ease-in' },
      { transform: 'none', offset: 0.15, easing: 'ease-out' },
      { transform: 'scaleX(0.86)', offset: 0.205, easing: 'ease-in' },
      { transform: 'none', offset: 0.255 },
      { transform: 'none', offset: 1 },
    ],
  },
  {
    move: 'flap',
    seconds: 4.2,
    // Starts once the wing is up.
    frames: [
      { transform: 'none', offset: 0 },
      { transform: 'none', offset: 0.05, easing: 'ease-in-out' },
      { transform: 'rotate(-24deg)', offset: 0.09, easing: 'ease-in-out' },
      { transform: 'rotate(8deg)', offset: 0.13, easing: 'ease-in-out' },
      { transform: 'rotate(-24deg)', offset: 0.17, easing: 'ease-in-out' },
      { transform: 'rotate(8deg)', offset: 0.21, easing: 'ease-in-out' },
      { transform: 'rotate(-14deg)', offset: 0.25, easing: 'ease-in-out' },
      { transform: 'none', offset: 0.3 },
      { transform: 'none', offset: 1 },
    ],
  },
];

/**
 * Runs loops on the parts marked with `data-move` while `on`. When they stop, each part eases back from where it was.
 * The browser runs the animations, so React does nothing between changes of mood.
 */
function useLoops(svg: RefObject<SVGSVGElement | null>, loops: Loop[], on: boolean, anyPhase: boolean) {
  useEffect(() => {
    const root = svg.current;
    if (!on || !root || !('animate' in root)) return;
    const running = loops.flatMap(({ move, seconds, frames }) =>
      [...root.querySelectorAll(`[data-move="${move}"]`)].map((part) => {
        const duration = seconds * 1000;
        const animation = part.animate(frames, { duration, iterations: Number.POSITIVE_INFINITY });
        if (anyPhase) animation.currentTime = Math.random() * duration;
        return { part, animation };
      }),
    );
    // A page can hold several storks, so those scrolled out of view stand still.
    const watcher = new IntersectionObserver(([entry]) => {
      for (const { animation } of running) entry?.isIntersecting ? animation.play() : animation.pause();
    });
    watcher.observe(root);
    return () => {
      watcher.disconnect();
      for (const { part, animation } of running) {
        const { transform } = getComputedStyle(part);
        animation.cancel();
        part.animate([{ transform }, { transform: 'none' }], { duration: CHANGE_MS, easing: 'ease-out' });
      }
    };
  }, [svg, loops, on, anyPhase]);
}

/** Gandrius. Decorative unless it gets a label. */
export function Stork({
  mood = 'idle',
  size = 200,
  label,
  shadow = true,
}: {
  mood?: StorkMood;
  size?: number;
  label?: string;
  shadow?: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const still = useReducedMotion() ?? false;
  useLoops(svg, always, !still, true);
  useLoops(svg, whenHappy, !still && mood === 'happy', false);

  const pose = poses[mood];
  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: named by aria-label, or hidden
    <svg
      ref={svg}
      {...named}
      viewBox="0 0 240 262"
      width={size}
      height={Math.round((size * 262) / 240)}
      style={{ flex: 'none', overflow: 'visible' }}
    >
      {shadow && (
        <g data-move="shadow" style={{ transformOrigin: FEET }}>
          <rect x="58" y="243" width="124" height="13" rx="6.5" fill="currentColor" opacity=".13" />
        </g>
      )}
      <g data-move="hop" style={{ transformOrigin: FEET }}>
        <path
          d="M100 186v58h22M128 188v56h22"
          fill="none"
          stroke={BILL}
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Joint turn={pose.body} at={HIPS} move="breathe">
          <path
            d="M48 154c0-34 34-50 68-46 34 3 52 24 46 52-5 26-32 38-62 36-32-2-52-18-52-42z"
            fill={BODY}
          />
          <path d="M54 172c8 16 26 23 46 24 30 2 57-10 62-36-14 16-60 26-108 12z" fill={SHADE} />
          <Joint part="head" turn={pose.neck} at={NECK}>
            <path
              d="M138 140c10-22-2-44 10-78"
              fill="none"
              stroke={BODY}
              strokeWidth="44"
              strokeLinecap="round"
            />
            <circle cx="150" cy="56" r="32" fill={BODY} />
            <path d="M118 100q22 12 45 2" fill="none" stroke="#FFC933" strokeWidth="8" />
            <path d="M118 108q22 12 45 2" fill="none" stroke="#2E9B54" strokeWidth="8" />
            <path d="M118 116q22 12 46 2" fill="none" stroke="#D93A3A" strokeWidth="8" />
            <Joint turn={pose.face} at={FACE} move="tilt">
              <Bill open={mood === 'happy'} />
              <Eyes mood={mood} />
            </Joint>
          </Joint>
          <Wing raised={mood === 'happy'} turn={pose.wing} />
        </Joint>
      </g>
    </svg>
  );
}

type JointProps = { turn: string; at: string; part?: string; move?: string; children: ReactNode };

/** A part that turns at `at`: the outer group holds the mood's pose, the inner one its loop. */
function Joint({ turn, at, part, move, children }: JointProps) {
  return (
    <g
      data-part={part}
      className="motion-reduce:transition-none!"
      style={{ transform: turn, transformOrigin: at, transition: `transform ${CHANGE_MS}ms ease-in-out` }}
    >
      {move ? (
        <g data-move={move} style={{ transformOrigin: at }}>
          {children}
        </g>
      ) : (
        children
      )}
    </g>
  );
}

/**
 * One of several drawings of the same part. While the mood changes, both drawings move through the same position
 * halfway, and that is where one replaces the other. `away` is where a drawing rests while it is hidden.
 */
function Version({
  shown,
  away,
  at,
  children,
}: {
  shown: boolean;
  away: string;
  at: string;
  children: ReactNode;
}) {
  const style: CSSProperties = {
    transform: shown ? 'none' : away,
    transformOrigin: at,
    opacity: shown ? 1 : 0,
    transition: `transform ${CHANGE_MS}ms ease-in-out, opacity 0s ${CHANGE_MS / 2}ms`,
  };
  return (
    <g className="motion-reduce:transition-none!" style={style}>
      {children}
    </g>
  );
}

function Wing({ raised, turn }: { raised: boolean; turn: string }) {
  return (
    <g data-part="wing" fill="var(--wing)">
      <Version shown={!raised} away="rotate(66deg)" at={SHOULDER}>
        <Joint turn={turn} at={SHOULDER}>
          <path d="M116 126c-20-18-62-10-74 20L20 176c-4 6 1 10 7 8l12-4-5 8c-3 6 3 9 8 6 40-10 70-30 74-68z" />
        </Joint>
      </Version>
      <Version shown={raised} away="rotate(-66deg)" at={SHOULDER}>
        <g data-move="flap" style={{ transformOrigin: SHOULDER }}>
          <path d="M104 122C88 96 62 74 26 62c-6-2-9 4-5 8l13 11-17-2c-6-1-8 6-3 9l17 8-13 2c-6 1-6 8 0 10 28 10 62 22 90 40z" />
        </g>
      </Version>
    </g>
  );
}

function Bill({ open }: { open: boolean }) {
  return (
    <>
      <Version shown={!open} away="rotate(-34deg)" at={BILL_HINGE}>
        <path d="M174 44l60 22c6 3 5 8-1 8l-60 2z" fill={BILL} />
      </Version>
      <Version shown={open} away="rotate(34deg)" at={BILL_HINGE}>
        <path d="M176 42l56-16c6-1 7 5 2 8l-56 32z" fill={BILL} />
      </Version>
      <Version shown={!open} away="rotate(8deg)" at={BILL_HINGE}>
        <path d="M174 62l60 9c3 2 2 3-1 3l-60 4z" fill={BILL_SHADE} />
      </Version>
      <Version shown={open} away="rotate(-8deg)" at={BILL_HINGE}>
        <path d="M178 60l46 12c5 2 4 8-2 7l-48-5z" fill={BILL_SHADE} />
      </Version>
    </>
  );
}

/* Shut halfway through the change, so a new look arrives with a blink. */
const SHUT = 'scaleY(-0.84)';

function Eyes({ mood }: { mood: StorkMood }) {
  return (
    <g data-part="eye">
      <Version shown={mood === 'idle'} away={SHUT} at={EYES}>
        <g data-move="blink" style={{ transformOrigin: '150px 54px' }}>
          <circle cx="150" cy="54" r="9" fill={EYE} />
          <circle cx="153" cy="51" r="3" fill="#fff" />
        </g>
      </Version>
      <Version shown={mood === 'happy'} away={SHUT} at={EYES}>
        <path d="M139 56q10-13 21 0" fill="none" stroke={EYE} strokeWidth="6" strokeLinecap="round" />
      </Version>
      <Version shown={mood === 'sad'} away={SHUT} at={EYES}>
        {/* Turned back against the bowed head. A lid that slopes towards the bill looks angry. */}
        <g transform="rotate(-24 150 56)">
          <g data-move="blink" style={{ transformOrigin: '150px 60px' }}>
            <circle cx="150" cy="56" r="10" fill={EYE} />
            <circle cx="152" cy="59" r="2.8" fill="#fff" />
            <path d="M137 42h27v13h-27z" fill={BODY} />
            <path d="M138 55h24" stroke={EYE} strokeWidth="5" strokeLinecap="round" />
          </g>
        </g>
      </Version>
    </g>
  );
}
