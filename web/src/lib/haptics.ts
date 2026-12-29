import type { SoundEffect } from '@/app/services';
import { isAppleMobile } from './device';

/* Android vibrates when a script asks for it. iPhones never do, but a real tap on a switch ticks: see TapTick. */

/** Milliseconds on, off, on. Short enough to feel like a tick, not like a phone call. */
const PATTERNS: Record<SoundEffect, number[]> = {
  tap: [8],
  right: [12, 60, 24],
  wrong: [45, 50, 45],
  win: [15, 60, 15, 60, 15, 60, 50],
};

/** Chrome on a computer has the function too, but nothing to vibrate. */
const canVibrate = () => 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;

export const canTick = () => isAppleMobile() && 'switch' in HTMLInputElement.prototype;

export const hasHaptics = () => canTick() || canVibrate();

export function vibrate(name: SoundEffect) {
  // Browsers refuse, and complain, until the page has been tapped.
  if (canVibrate() && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(PATTERNS[name]);
}
