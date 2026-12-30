import type { ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { Stork } from '@/ui/Stork';

type Props = {
  onNew: () => void;
  onKnowsSome: () => void;
  /** Links under the buttons. */
  footer?: ReactNode;
};

export function Welcome({ onNew, onKnowsSome, footer }: Props) {
  return (
    <main className="flex h-dvh flex-col overflow-y-auto sm:landscape:flex-row">
      <div className="relative min-h-[120px] flex-1">
        <Scene />
      </div>
      <div className="mx-auto flex w-full max-w-lg flex-none flex-col sm:landscape:my-auto sm:landscape:w-1/2 sm:landscape:max-w-xl lg:landscape:px-12">
        <div className="px-6 pt-6 pb-5">
          <h1
            tabIndex={-1}
            className="font-extrabold text-[clamp(1.75rem,9.2vw,2.25rem)] leading-[1.1] outline-none"
          >
            Learn Lithuanian
          </h1>
          <p className="mt-2.5 text-lg text-muted leading-[1.45]">
            Short lessons, real sentences, every ending explained.
          </p>
        </div>
        <div className="sticky bottom-0 flex flex-col gap-3.5 bg-ground px-6 pt-4 pb-7">
          <Button onClick={onNew}>Start from zero</Button>
          <Button variant="secondary" onClick={onKnowsSome}>
            I know some already
          </Button>
          {footer}
        </div>
      </div>
    </main>
  );
}

/**
 * The stork on its nest. The viewBox holds what must always show, the stork and the nest, and the sky and fields go on
 * far outside it, so the picture fills a box of any shape.
 */
function Scene() {
  return (
    <svg
      role="img"
      aria-label="A stork on its nest above a Lithuanian field"
      viewBox="0 80 390 360"
      className="absolute inset-0 size-full"
    >
      <path d="M-2000-2000h4400v4400h-4400z" fill="#BFE3FA" />
      <path
        d="M30 128a22 22 0 0 1 24-22 30 30 0 0 1 56 4 20 20 0 0 1 4 40H48a20 20 0 0 1-18-22zM262 208a16 16 0 0 1 18-16 22 22 0 0 1 42 3 15 15 0 0 1 3 30h-50a15 15 0 0 1-13-17z"
        fill="#fff"
      />
      <path d="M-2000 372H0c70-34 130-28 200-6s130 20 190-14h2000v2000h-4390z" fill="#8CCB74" />
      <path d="M-2000 420H0c90-30 180-10 250 6s110 6 140-8h2000v2000h-4390z" fill="#4FA356" />
      <path d="M286 352l26-22 26 22v36h-52z" fill="#C9542F" />
      <path d="M280 356l32-28 32 28-6 6-26-22-26 22z" fill="#6B3E22" />
      {/* Dusk in dark mode, with the light on in the house. */}
      <path d="M-2000-2000h4400v4400h-4400z" className="fill-ground opacity-0 dark:opacity-55" />
      <circle cx="312" cy="96" r="44" fill="#FFB81C" />
      <path d="M306 366h12v22h-12z" fill="#FFE3A6" />
      <path d="M186 330h20v2000h-20z" fill="#7A5236" />
      <path d="M196 330h10v2000h-10z" fill="#5E3D27" />
      <path d="M116 310c8 34 152 34 160 0z" fill="#8A5F3C" />
      <path
        d="M108 306l60 20M284 306l-64 22M126 322l80-8M270 320l-90-8"
        stroke="#5E3D27"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <g transform="translate(84 76)">
        <Stork size={218} shadow={false} />
      </g>
    </svg>
  );
}
