import type { SoundEffect } from '@/app/services';

type Tone = { pitch: number; at: number; length: number; shape: OscillatorType; volume: number };

const bell = (pitch: number, at: number, length: number): Tone => ({
  pitch,
  at,
  length,
  shape: 'triangle',
  volume: 0.16,
});
const buzz = (pitch: number, at: number, length: number): Tone => ({
  pitch,
  at,
  length,
  shape: 'sawtooth',
  volume: 0.07,
});

const EFFECTS: Record<SoundEffect, Tone[]> = {
  tap: [{ pitch: 520, at: 0, length: 0.06, shape: 'sine', volume: 0.08 }],
  right: [bell(660, 0, 0.14), bell(990, 0.09, 0.24)],
  wrong: [buzz(230, 0, 0.18), buzz(170, 0.13, 0.26)],
  win: [bell(523, 0, 0.2), bell(659, 0.11, 0.2), bell(784, 0.22, 0.2), bell(1047, 0.33, 0.6)],
};

export function playEffect(context: AudioContext, name: SoundEffect) {
  for (const { pitch, at, length, shape, volume } of EFFECTS[name]) {
    const tone = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + at;
    tone.type = shape;
    tone.frequency.value = pitch;
    // Fading in and out avoids clicks.
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    tone.connect(gain).connect(context.destination);
    tone.start(start);
    tone.stop(start + length + 0.02);
  }
}
