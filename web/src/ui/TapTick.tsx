import { useSyncExternalStore } from 'react';
import { canTick } from '@/lib/device';

const neverChanges = () => () => {};

/**
 * Makes an iPhone tick when the button around it is tapped. The button has to be `relative`.
 *
 * Safari only ticks when a finger flips a switch, not when a script does. So this puts a clear label over the button:
 * the tap reaches the button as usual, and then flips a hidden switch that belongs to the label.
 */
export function TapTick() {
  // The build finishes some pages without knowing the phone, so there the label comes a moment later.
  const ticks = useSyncExternalStore(neverChanges, canTick, () => false);
  if (!ticks) return null;
  return (
    <label aria-hidden="true" className="tap-tick absolute -inset-[3px] touch-manipulation">
      <input
        type="checkbox"
        {...{ switch: '' }}
        tabIndex={-1}
        className="invisible absolute size-px"
        // Otherwise the button would hear one tap twice.
        onClick={(event) => event.stopPropagation()}
      />
    </label>
  );
}
