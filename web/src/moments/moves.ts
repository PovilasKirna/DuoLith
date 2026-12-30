/* The timing of the pictures, for the browser's own animations: React does nothing while they run. */

/** Milliseconds from the start, how the part looks then, and how it gets from there to the next. */
export type Frame = [at: number, look: string | Keyframe, easing?: string];
/** Frames of the whole moment, or of something that goes round and round. */
export type Move = Frame[] | { every: number; frames: Frame[] };
/** For the parts marked with `data-move`. */
export type Moves = Record<string, Move>;

export const EASE = 'ease-in-out';
export const SLOWING = 'cubic-bezier(.2,.8,.3,1)';
export const SPEEDING = 'cubic-bezier(.6,0,.9,.4)';
/** Goes a little too far, and comes back. */
export const SPRING = 'cubic-bezier(.3,1.5,.5,1)';

/*
 * Pictures are drawn for a screen of 390 by 844, and grow and shrink with the screen. `--u` is one of its pixels. It's
 * set by MomentProvider.
 */
export const STAGE = { width: 390, height: 844 };
export const u = (length: number) => `calc(var(--u) * ${length})`;
/** Moves a part by so many pixels of the picture. */
export const by = (x: number, y = 0) => `translate(${u(x)}, ${u(y)})`;
/** Where a part is in the picture, and how large. */
export const at = (left: number, top: number, width?: number, height?: number) => ({
  left: u(left),
  top: u(top),
  width: width && u(width),
  height: height && u(height),
});

export type View = {
  /** Pixels of the window for one of the picture. */
  unit: number;
  /** How much of the window is on each side of the picture, and above it. In pixels of the picture. */
  side: number;
  above: number;
};
export function viewOf(width: number, height: number): View {
  const unit = Math.min(width / STAGE.width, height / STAGE.height);
  return { unit, side: (width / unit - STAGE.width) / 2, above: (height / unit - STAGE.height) / 2 };
}

/** Before its first frame a part looks like the first one, and after its last frame like the last one. */
export function toKeyframes(frames: Frame[], length: number): Keyframe[] {
  const keyframes = frames.map(([ms, look, easing]) => ({
    ...(typeof look === 'string' ? { transform: look } : look),
    offset: ms / length,
    ...(easing && { easing }),
  }));
  const [first, last] = [keyframes[0], keyframes.at(-1)];
  return [
    ...(first && first.offset > 0 ? [{ ...first, offset: 0, easing: 'linear' }] : []),
    ...keyframes,
    ...(last && last.offset < 1 ? [{ ...last, offset: 1 }] : []),
  ];
}

/** Starts every move, and gives them back. */
export function start(layer: HTMLElement, moves: Moves, length: number) {
  return Object.entries(moves).flatMap(([name, move]) =>
    [...layer.querySelectorAll(`[data-move="${name}"]`)].map((part) =>
      Array.isArray(move)
        ? part.animate(toKeyframes(move, length), { duration: length, fill: 'both' })
        : part.animate(toKeyframes(move.frames, move.every), {
            duration: move.every,
            iterations: Number.POSITIVE_INFINITY,
          }),
    ),
  );
}

/** Whether a move ends, unlike a wing that flaps for as long as it's there. */
export const ends = (one: Animation) => one.effect?.getTiming().iterations === 1;
