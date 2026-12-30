import { useReducedMotion } from 'motion/react';
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { Belly, BODY, bills, EYE, eyes, joints, Leg, legs, Neck, Shadow, wings } from './StorkParts';

export type StorkMood = 'idle' | 'happy' | 'sad';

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
        <g data-move="shadow" style={{ transformOrigin: joints.feet }}>
          <Shadow />
        </g>
      )}
      <g data-move="hop" style={{ transformOrigin: joints.feet }}>
        <Leg d={legs.back + legs.front} />
        <Joint turn={pose.body} at={joints.hips} move="breathe">
          <Belly />
          <Joint part="head" turn={pose.neck} at={joints.neck}>
            <Neck>
              <Joint turn={pose.face} at={joints.face} move="tilt">
                <Bill open={mood === 'happy'} />
                <Eyes mood={mood} />
              </Joint>
            </Neck>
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
      <Version shown={!raised} away="rotate(66deg)" at={joints.shoulder}>
        <Joint turn={turn} at={joints.shoulder}>
          <path d={wings.down} />
        </Joint>
      </Version>
      <Version shown={raised} away="rotate(-66deg)" at={joints.shoulder}>
        <g data-move="flap" style={{ transformOrigin: joints.shoulder }}>
          <path d={wings.up} />
        </g>
      </Version>
    </g>
  );
}

function Bill({ open }: { open: boolean }) {
  return (
    <>
      <Version shown={!open} away="rotate(-34deg)" at={joints.bill}>
        {bills.shut.top}
      </Version>
      <Version shown={open} away="rotate(34deg)" at={joints.bill}>
        {bills.open.top}
      </Version>
      <Version shown={!open} away="rotate(8deg)" at={joints.bill}>
        {bills.shut.bottom}
      </Version>
      <Version shown={open} away="rotate(-8deg)" at={joints.bill}>
        {bills.open.bottom}
      </Version>
    </>
  );
}

/* Shut halfway through the change, so a new look arrives with a blink. */
const SHUT = 'scaleY(-0.84)';

function Eyes({ mood }: { mood: StorkMood }) {
  return (
    <g data-part="eye">
      <Version shown={mood === 'idle'} away={SHUT} at={joints.eyes}>
        <g data-move="blink" style={{ transformOrigin: '150px 54px' }}>
          {eyes.open}
        </g>
      </Version>
      <Version shown={mood === 'happy'} away={SHUT} at={joints.eyes}>
        {eyes.happy}
      </Version>
      <Version shown={mood === 'sad'} away={SHUT} at={joints.eyes}>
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
