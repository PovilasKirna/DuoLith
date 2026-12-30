import { Medal } from './Medal';
import { at, by, EASE, SLOWING, SPEEDING, u } from './moves';
import { Puppet } from './Puppet';
import { type Scene, Stage } from './scene';

const LEAVES = 1600;
const MEDAL = { x: 110, y: 232 };

/** Night spreads from the button, a medal drops and the stork leans in. It closes at the medal, onto the lesson. */
export const hard: Scene<'hard'> = {
  length: 1900,
  leaves: LEAVES,
  says: () => 'No mistakes for gold',
  moves: ({ unit, side, above }, { from }) => {
    const button = `${from.x}px ${from.y}px`;
    const medal = `${(side + MEDAL.x) * unit}px ${(above + MEDAL.y) * unit}px`;
    const night = (size: string, place: string) => ({ clipPath: `circle(${size} at ${place})` });
    return {
      page: [
        [0, night('0px', button), SPEEDING],
        [280, night('150vmax', button)],
        [LEAVES, night('150vmax', button)],
        [LEAVES + 1, night('150vmax', medal), SLOWING],
        [LEAVES + 300, night('0px', medal)],
      ],
      stork: [
        [220, `${by(330 + side)} rotate(24deg)`, 'cubic-bezier(.2,1.15,.4,1)'],
        [620, 'none'],
        [LEAVES - 60, 'none', SPEEDING],
        [LEAVES + 200, `${by(330 + side)} rotate(16deg)`],
      ],
      neck: [
        [620, 'rotate(-8deg)', EASE],
        [860, 'rotate(7deg)', EASE],
        [1060, 'none'],
      ],
      eyes: [
        [1050, 'none'],
        [1110, 'scaleY(.08)'],
        [1180, 'none'],
      ],
      drop: [
        [300, by(0, -560 - above), SLOWING],
        [640, by(0, 14), EASE],
        [760, 'none'],
      ],
      swing: [
        [380, 'rotate(-7deg)', EASE],
        [740, 'rotate(5deg)', EASE],
        [1060, 'rotate(-3.5deg)', EASE],
        [1360, 'rotate(1.5deg)', EASE],
        [LEAVES, 'none'],
      ],
      words: [
        [420, { transform: by(0, 24), opacity: 0 }, SLOWING],
        [660, { transform: 'none', opacity: 1 }],
      ],
    };
  },
  Picture: () => (
    <div data-move="page" className="absolute inset-0 bg-night text-white [--wing:#585369]">
      <Stage>
        <svg
          data-move="drop"
          aria-hidden="true"
          viewBox="0 0 190 470"
          className="absolute overflow-visible"
          style={at(0, 0, 190, 470)}
        >
          {/* The ribbon is long enough for a screen that is higher than the picture. */}
          <g data-move="swing" style={{ transformOrigin: '110px -190px' }} fill="none" strokeWidth="8">
            <path d="M102-600v762" stroke="#FFC933" />
            <path d="M110-600v762" stroke="#2E9B54" />
            <path d="M118-600v762" stroke="#D93A3A" />
            <path d="M110 154v16" strokeWidth="14" strokeLinecap="round" className="stroke-amber-edge" />
            <Medal x={MEDAL.x} y={228} radius={60} />
          </g>
        </svg>
        <div
          data-move="stork"
          className="absolute"
          style={{ ...at(118, 262, 400, 437), transformOrigin: '60% 100%' }}
        >
          <Puppet left={0} top={0} size={400} flipped />
        </div>
        <p
          data-move="words"
          className="absolute font-extrabold leading-[1.08] tracking-[-.01em]"
          style={{ ...at(28, 716, 334), fontSize: u(44) }}
        >
          No mistakes
          <br />
          <span className="text-amber">for gold</span>
        </p>
      </Stage>
    </div>
  ),
};
