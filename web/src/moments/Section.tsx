import type { ReactNode } from 'react';
import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import type { Topic } from '@/types';
import { Icon } from '@/ui/Icon';
import { at, by, EASE, SLOWING, SPEEDING, SPRING, u } from './moves';
import { green, Oval } from './Oval';
import { Puppet } from './Puppet';
import { type Scene, Stage } from './scene';

const LEAVES = 1900;
const DRIFT = 'cubic-bezier(.4,.1,.5,1)';

/** The stork flies on. The sign of the section gets its tick and goes, and the one of the next comes. */
export const section: Scene<'section'> = {
  length: 2100,
  leaves: LEAVES,
  says: ({ done, next }) => `Section done: ${done.translation}.${next ? ` Next: ${next.translation}.` : ''}`,
  moves: ({ side }, { next }) => ({
    page: [
      [0, { opacity: 0 }],
      [200, { opacity: 1 }],
      [LEAVES, { opacity: 1 }],
      [LEAVES + 200, { opacity: 0 }],
    ],
    trip: [
      [100, `${by(-330 - side, 150)} rotate(-14deg)`, SLOWING],
      [700, 'none', EASE],
      [1250, by(0, -14), SPEEDING],
      [LEAVES + 60, `${by(400 + side, -120)} rotate(-12deg)`],
    ],
    bob: {
      every: 380,
      frames: [
        [0, by(0, 7), EASE],
        [190, by(0, -7), EASE],
        [380, by(0, 7)],
      ],
    },
    wing: {
      every: 380,
      frames: [
        [0, 'rotate(34deg)', EASE],
        [190, 'rotate(-58deg)', EASE],
        [380, 'rotate(34deg)'],
      ],
    },
    far: [
      [0, by(120), DRIFT],
      [LEAVES, by(-200)],
    ],
    near: [
      [0, by(320), DRIFT],
      [LEAVES, by(-420)],
    ],
    tick: [
      [260, 'scale(0)', SPRING],
      [460, 'none'],
    ],
    words: [
      [200, { transform: by(0, -20), opacity: 0 }, SLOWING],
      [460, { transform: 'none', opacity: 1 }],
    ],
    // After the last section of a level, its sign stays.
    ...(next && {
      done: [
        [560, 'none', EASE],
        [1060, by(-410 - side)],
      ],
      next: [
        [560, by(410 + side), EASE],
        [1060, 'none'],
      ],
    }),
  }),
  Picture: ({ moment: { level, done, next } }) => (
    <div data-move="page" className={cn(levelColour(level), 'absolute inset-0 bg-(--level) text-white')}>
      <Stage>
        <div data-move="far">
          {[-420, 10, 270, 430, 790].map((left, i) => (
            <Cloud key={left} left={left} top={[250, 250, 330, 240, 320][i] ?? 250} width={130} faint />
          ))}
        </div>
        <div data-move="near">
          {[-380, 30, 400, 620, 960].map((left, i) => (
            <Cloud key={left} left={left} top={[380, 450, 230, 440, 260][i] ?? 440} width={190} />
          ))}
        </div>
        <p
          data-move="words"
          className="absolute text-center font-extrabold leading-[1.08]"
          style={{ ...at(0, 110, 390), fontSize: u(44) }}
        >
          Section done!
        </p>
        <div data-move="trip" className="absolute" style={at(58, 250, 262, 286)}>
          <div data-move="bob" className="[--wing:#26252b]">
            <Puppet
              left={0}
              top={0}
              size={262}
              happy
              pose={{
                'back leg': 'rotate(66deg)',
                'front leg': 'rotate(72deg)',
                neck: 'rotate(34deg)',
                face: 'rotate(-30deg)',
                wing: 'rotate(20deg)',
              }}
            />
          </div>
        </div>
        <Sign name="done" topic={done} isAway={!!next}>
          <span data-move="tick">
            <Oval width={58} className={green}>
              <Icon name="check" weight={3.4} />
            </Oval>
          </span>
        </Sign>
        {next && (
          <Sign name="next" topic={next}>
            <Oval width={58} className={green}>
              <Icon name="star" />
            </Oval>
          </Sign>
        )}
      </Stage>
    </div>
  ),
};

function Cloud({ left, top, width, faint }: { left: number; top: number; width: number; faint?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 60"
      className="absolute fill-white"
      style={{ ...at(left, top, width), opacity: faint ? 0.1 : 0.16 }}
    >
      <path d="M22 54a18 18 0 0 1 2-36 26 26 0 0 1 48-6 20 20 0 0 1 28 14 14 14 0 0 1-2 28z" />
    </svg>
  );
}

type SignProps = {
  name: string;
  topic: Topic;
  /** Gone already, for people who see the picture without its moves. */
  isAway?: boolean;
  children: ReactNode;
};

function Sign({ name, topic, isAway, children }: SignProps) {
  return (
    <div
      data-move={name}
      className={'absolute flex items-center justify-between bg-white text-(--level-edge)'}
      style={{
        ...at(30, 566, 330),
        gap: u(12),
        padding: `${u(18)} ${u(22)}`,
        borderRadius: u(24),
        boxShadow: `0 ${u(7)} 0 var(--level-edge)`,
        transform: isAway ? by(-2000) : undefined,
      }}
    >
      <span className="leading-tight" style={{ fontSize: u(18) }}>
        <b lang="lt" className="block text-balance" style={{ fontSize: u(24) }}>
          {topic.name}
        </b>
        {topic.translation}
      </span>
      {children}
    </div>
  );
}
