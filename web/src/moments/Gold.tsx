import { Icon } from '@/ui/Icon';
import { Medal } from './Medal';
import { at, by, EASE, type Frame, SLOWING, SPEEDING, SPRING, u } from './moves';
import { golden, green, Oval } from './Oval';
import { Puppet } from './Puppet';
import { type Scene, Stage } from './scene';

const LEAVES = 1800;

const flaps = Array.from({ length: 6 }, (_, i): Frame[] => [
  [700 + i * 180, 'rotate(-26deg)', EASE],
  [790 + i * 180, 'rotate(16deg)', EASE],
]).flat();

/** The green step flips over to gold, which fills the screen. The stork wears the medal, and flies to the results. */
export const gold: Scene<'gold'> = {
  length: 2150,
  leaves: LEAVES,
  says: () => 'Gold!',
  moves: ({ above }) => ({
    page: [
      [LEAVES + 200, { opacity: 1 }],
      [LEAVES + 350, { opacity: 0 }],
    ],
    coin: [
      [0, 'scale(0)', SPRING],
      [260, 'scale(1.5)', EASE],
      [400, 'scale(1.5)', SPEEDING],
      [500, 'scale(0, 1.6)', SLOWING],
      [600, 'scale(1.6)'],
    ],
    // Gone once the screen is gold.
    step: [
      [859, { opacity: 1 }],
      [860, { opacity: 0 }],
    ],
    green: [
      [499, { opacity: 1 }],
      [500, { opacity: 0 }],
    ],
    fill: [
      [590, 'scale(0)', SPEEDING],
      [860, 'scale(1)'],
    ],
    rays: [
      [780, 'scale(0)', SLOWING],
      [1150, 'scale(1) rotate(14deg)'],
      [LEAVES, 'scale(1) rotate(30deg)', SPEEDING],
      [LEAVES + 250, 'scale(0) rotate(40deg)'],
    ],
    stork: [
      [700, by(0, 620 + above), 'cubic-bezier(.2,1.25,.4,1)'],
      [1120, 'none'],
    ],
    all: [
      [1200, 'none', 'ease-out'],
      [1330, 'translateY(-20px)', 'ease-in'],
      [1460, 'scale(1.04, .94)', 'ease-out'],
      [1540, 'none'],
    ],
    wing: [...flaps, [1850, 'none']],
    medal: [
      [900, 'rotate(-16deg)', EASE],
      [1150, 'rotate(14deg)', EASE],
      [1400, 'rotate(-9deg)', EASE],
      [1650, 'rotate(5deg)', EASE],
      [1850, 'none'],
    ],
    word: [
      [960, { transform: 'scale(.4)', opacity: 0 }, SPRING],
      [1200, { transform: 'none', opacity: 1 }],
      [LEAVES, { transform: 'none', opacity: 1 }],
      [LEAVES + 120, { transform: 'none', opacity: 0 }],
    ],
  }),
  onLeave: flyToThePage,
  Picture: () => (
    <div data-move="page" className="absolute inset-0 bg-ground text-on-amber">
      <span
        data-move="fill"
        className="absolute top-1/2 left-1/2 size-[150vmax] -translate-1/2 rounded-full bg-amber"
      />
      <Stage>
        <div data-move="step" className="opacity-0">
          <span data-move="coin" className="absolute" style={at(155, 386, 80, 72)}>
            <span className="absolute">
              <Oval width={80} className={golden}>
                <Icon name="star" />
              </Oval>
            </span>
            <span data-move="green" className="absolute">
              <Oval width={80} className={green}>
                <Icon name="star" />
              </Oval>
            </span>
          </span>
        </div>
      </Stage>
      <svg
        data-move="rays"
        aria-hidden="true"
        viewBox="-100 -100 200 200"
        className="absolute top-1/2 left-1/2 size-[150vmax] -translate-1/2 fill-amber-shine opacity-55"
      >
        {Array.from({ length: 12 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the rays are only told apart by their place
          <path key={i} d="M0 0L-7.4-100H7.4z" transform={`rotate(${i * 30})`} />
        ))}
      </svg>
      <Stage>
        <div data-move="stork" className="absolute inset-0">
          <Puppet
            left={42}
            top={236}
            size={306}
            happy
            medal={
              <g data-move="medal" style={{ transformOrigin: '146px 124px' }}>
                <path d="M146 122v14" strokeWidth="6" strokeLinecap="round" className="stroke-amber-edge" />
                <Medal x={146} y={156} radius={23} />
              </g>
            }
          />
        </div>
        <p
          data-move="word"
          className="absolute text-center font-extrabold leading-none"
          style={{ ...at(0, 612, 390), fontSize: u(64) }}
        >
          Gold!
        </p>
      </Stage>
    </div>
  ),
};

/** The stork goes to where the one on the results is, so that it seems to be the same one. */
function flyToThePage(layer: HTMLElement) {
  const stork = layer.querySelector<HTMLElement>('[data-move="stork"]');
  const here = stork?.querySelector('[data-puppet]')?.getBoundingClientRect();
  const there = document.querySelector('main svg[viewBox="0 0 240 262"]')?.getBoundingClientRect();
  if (!stork || !here || !there) return;
  const origin = stork.getBoundingClientRect();
  stork.style.transformOrigin = `${here.left - origin.left}px ${here.top - origin.top}px`;
  const place = `translate(${there.left - here.left}px, ${there.top - here.top}px)`;
  stork.animate([{ transform: 'none' }, { transform: `${place} scale(${there.width / here.width})` }], {
    duration: 260,
    easing: EASE,
    fill: 'forwards',
  });
}
