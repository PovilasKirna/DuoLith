import { Icon } from '@/ui/Icon';
import { at, by, EASE, type Frame, type Moves, SLOWING, SPEEDING, SPRING, u } from './moves';
import { Oval } from './Oval';
import { Puppet } from './Puppet';
import { type Scene, Stage } from './scene';

/** When the stork is on the first stone, and how long it takes to the next. */
const FIRST = 260;
const STEP = 190;
const LAST = FIRST + 4 * STEP;
const STONES = [0, 1, 2, 3, 4].map((i) => ({ middle: 47 + 74 * i, at: FIRST + STEP * i }));
/** From the left of the stork's picture to its feet. */
const FEET = 104;

const swinging = (every: number, from: string, to: string) => ({
  every,
  frames: [
    [0, from, EASE],
    [every / 2, to, EASE],
    [every, from],
  ] satisfies Frame[],
});

/** The stork runs over five stones, and each gets its tick. */
export const five: Scene<'five'> = {
  length: 1500,
  leaves: 1300,
  says: () => '5 in a row!',
  moves: ({ side }) => {
    const stones: Moves = {};
    for (const [i, stone] of STONES.entries()) {
      stones[`stone ${i}`] = [
        [stone.at - 10, 'none', 'ease-out'],
        [stone.at + 60, by(0, 9), SPRING],
        [stone.at + 260, 'none'],
      ];
      stones[`tick ${i}`] = [
        [stone.at, 'scale(0)', SPRING],
        [stone.at + 200, 'scale(1)'],
      ];
    }
    return {
      ...stones,
      page: [
        [0, 'translateX(-100%)', SLOWING],
        [200, 'none'],
        [1300, 'none', SPEEDING],
        [1500, 'translateX(100%)'],
      ],
      run: [
        [60, by(-240 - side)],
        [FIRST, by(47 - FEET)],
        [LAST, by(47 + 4 * 74 - FEET)],
        [LAST + 330, by(420 + side)],
      ],
      bounce: [
        [60, 'none', 'ease-out'],
        ...STONES.flatMap((stone): Frame[] => [
          [stone.at - 85, by(0, -20), 'ease-in'],
          [stone.at, 'none', 'ease-out'],
        ]),
        [LAST + 110, by(0, -16), 'ease-in'],
        [LAST + 220, 'none'],
      ],
      'back leg': swinging(2 * STEP, 'rotate(-38deg)', 'rotate(42deg)'),
      'front leg': swinging(2 * STEP, 'rotate(42deg)', 'rotate(-38deg)'),
      wing: swinging(STEP, 'rotate(-20deg)', 'rotate(18deg)'),
      words: [
        [160, 'scale(0)', SPRING],
        [420, 'none'],
        [LAST, 'none', 'ease-out'],
        [LAST + 90, 'scale(1.1)', EASE],
        [LAST + 220, 'none'],
      ],
    };
  },
  Picture: () => (
    <div data-move="page" className="absolute inset-0 bg-meadow text-white">
      <Stage>
        <div
          data-move="words"
          className="absolute text-center font-extrabold leading-none"
          style={at(0, 166, 390)}
        >
          <p style={{ fontSize: u(128) }}>5</p>
          <p style={{ fontSize: u(44) }}>in a row!</p>
        </div>
        {STONES.map(({ middle }, i) => (
          <div
            key={middle}
            data-move={`stone ${i}`}
            className="absolute"
            style={at(middle - 31, 552, 62, 56)}
          >
            <Oval width={62} className="absolute bg-meadow-edge [--node-edge:#0d4420]" />
            <div data-move={`tick ${i}`} className="absolute">
              <Oval width={62} className="bg-white text-meadow [--node-edge:#bbdcc5]">
                <Icon name="check" weight={3.6} />
              </Oval>
            </div>
          </div>
        ))}
        <div data-move="run" className="absolute" style={{ ...at(0, 346), transform: by(210) }}>
          <div data-move="bounce">
            <Puppet
              left={0}
              top={0}
              size={198}
              happy
              pose={{ 'back leg': 'rotate(-34deg)', 'front leg': 'rotate(38deg)', body: 'rotate(7deg)' }}
            />
          </div>
        </div>
      </Stage>
    </div>
  ),
};
