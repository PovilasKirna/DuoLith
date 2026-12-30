import type { ReactNode } from 'react';
import { Belly, bills, eyes, joints, Leg, legs, Neck, Shadow, wings } from '@/ui/StorkParts';
import { at } from './moves';

type Part = 'all' | 'back leg' | 'front leg' | 'body' | 'neck' | 'face' | 'wing';

type Props = {
  left: number;
  top: number;
  size: number;
  happy?: boolean;
  /** How the parts are held. Each part also has its name as `data-move`, and the eyes too. */
  pose?: Partial<Record<Part, string>>;
  /** Hangs from the scarf, behind the wing. */
  medal?: ReactNode;
  shadow?: boolean;
  /** Looks to the left. */
  flipped?: boolean;
};

/** Gandrius with parts that move on their own, for a picture that is played once. The pages have ui/Stork. */
export function Puppet({ left, top, size, happy = false, pose = {}, medal, shadow, flipped }: Props) {
  const part = (name: Part, origin: string, children: ReactNode) => (
    <g data-move={name} style={{ transformOrigin: origin, transform: pose[name] }}>
      {children}
    </g>
  );
  const bill = happy ? bills.open : bills.shut;
  return (
    <svg
      aria-hidden="true"
      data-puppet
      viewBox="0 0 240 262"
      className="absolute overflow-visible"
      style={{ ...at(left, top, size, (size * 262) / 240), transform: flipped ? 'scaleX(-1)' : undefined }}
    >
      {shadow && <Shadow />}
      {part(
        'all',
        joints.feet,
        <>
          {part('back leg', '100px 186px', <Leg d={legs.back} />)}
          {part('front leg', '128px 188px', <Leg d={legs.front} />)}
          {part(
            'body',
            joints.hips,
            <>
              <Belly />
              {part(
                'neck',
                joints.neck,
                <Neck>
                  {part(
                    'face',
                    joints.face,
                    <>
                      {bill.top}
                      {bill.bottom}
                      <g data-move="eyes" style={{ transformOrigin: '150px 54px' }}>
                        {happy ? eyes.happy : eyes.open}
                      </g>
                    </>,
                  )}
                </Neck>,
              )}
              {medal}
              {part('wing', joints.shoulder, <path d={happy ? wings.up : wings.down} fill="var(--wing)" />)}
            </>,
          )}
        </>,
      )}
    </svg>
  );
}
