import { Medal } from './Medal';
import { at, by, EASE, SLOWING, u } from './moves';
import { Puppet } from './Puppet';
import { type Scene, Stage } from './scene';

const ROLLING = 'cubic-bezier(.3,.2,.8,.8)';

/** The medal drops off, bounces and rolls away, and the stork looks after it. The shortest one: nobody has to dwell on it. */
export const lost: Scene<'lost'> = {
  length: 1400,
  leaves: 1280,
  says: () => 'Gold is gone. Keep going!',
  moves: ({ side }) => ({
    page: [
      [0, { opacity: 0 }],
      [120, { opacity: 1 }],
      [1280, { opacity: 1 }],
      [1400, { opacity: 0 }],
    ],
    fall: [
      [200, 'none', 'ease-in'],
      [440, by(0, 82), 'ease-out'],
      [570, by(0, 44), 'ease-in'],
      [700, by(0, 82), 'ease-out'],
      [770, by(0, 70), 'ease-in'],
      [840, by(0, 82)],
    ],
    roll: [
      [440, 'none', ROLLING],
      [1220, by(260 + side)],
    ],
    spin: [
      [440, 'none', ROLLING],
      [1220, `rotate(${500 + side * 1.9}deg)`],
    ],
    neck: [
      [240, 'none', SLOWING],
      [480, 'rotate(16deg)'],
      [720, 'rotate(16deg)', EASE],
      [1140, 'rotate(3deg)'],
    ],
    face: [
      [240, 'none', SLOWING],
      [480, 'rotate(34deg)'],
      [720, 'rotate(30deg)', EASE],
      [1140, 'rotate(4deg)'],
    ],
    eyes: [
      [1140, 'none'],
      [1200, 'scaleY(.08)'],
      [1260, 'none'],
    ],
    words: [
      [160, { transform: by(0, 14), opacity: 0 }, SLOWING],
      [360, { transform: 'none', opacity: 1 }],
    ],
  }),
  Picture: () => (
    <div data-move="page" className="absolute inset-0 bg-soft text-ink">
      <Stage>
        <Puppet
          left={40}
          top={226}
          size={270}
          pose={{ neck: 'rotate(10deg)', face: 'rotate(14deg)' }}
          shadow
        />
        <div data-move="roll" className="absolute" style={{ ...at(174, 372, 60, 60), transform: by(120) }}>
          <div data-move="fall" style={{ transform: by(0, 82) }}>
            <svg data-move="spin" aria-hidden="true" viewBox="0 0 60 60" className="block w-full">
              <Medal x={30} y={30} radius={29} />
            </svg>
          </div>
        </div>
        <div data-move="words" className="absolute text-center" style={at(20, 574, 350)}>
          <p className="font-extrabold leading-[1.08]" style={{ fontSize: u(38) }}>
            Gold is gone
          </p>
          <p className="text-muted" style={{ fontSize: u(21), marginTop: u(10) }}>
            Keep going!
          </p>
        </div>
      </Stage>
    </div>
  ),
};
