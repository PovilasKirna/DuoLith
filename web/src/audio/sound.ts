import type { Course, Sound } from '@/app/services';
import { normalise, plain } from '@/engine/text';
import { isAppleMobile } from '@/lib/device';
import type { ItemId } from '@/types';
import { createDeviceVoice } from './device-voice';
import { playEffect } from './effects';
import { silentWav } from './silence';

/** `hash` names the file. `says` and `meaning` are there when it says more than the text. */
export type Recording = { hash: string; says?: string | null; meaning?: string | null };

/** By the words they say, so that "katė" also serves "kat[ė]". */
export type Recordings = ReadonlyMap<string, Recording>;

type Options = {
  course: Pick<Course, 'item'>;
  recordings: Recordings;
  /** Asked at every effect, so that the setting works at once. */
  effectsOn: () => boolean;
};

type ClosableSound = Sound & {
  /** For a page that makes way for the app. Taps are the app's from then on, and phones allow only a few contexts. */
  close(): void;
};

const SLOW = 0.7;
const DEVICE_VOICE_RATE = 0.85;
const RESUME_WAIT_MS = 400;
/** A second of sound takes 350 kB once it's decoded, and someone can listen to a thousand recordings in a row. */
const MOST_DECODED = 100;

/** Without this, the ringer switch of an iPhone also mutes the lesson. Only Safari has it. */
function playLikeMedia() {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = 'playback';
}

/** Keeps the result of a load, but forgets a failed one so that the next tap tries again. */
function remember<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const known = cache.get(key);
  if (known !== undefined) return known;
  const loading = load().catch((error: unknown) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, loading);
  return loading;
}

/** Make one for the whole app: it keeps the recordings it has loaded, and listens for the tap that unlocks sound. */
export function createSound({ course, recordings, effectsOn }: Options): ClosableSound {
  const files = new Map<string, Promise<ArrayBuffer>>();
  const decoded = new Map<string, Promise<AudioBuffer>>();
  const deviceVoice = createDeviceVoice();
  const element = new Audio();
  element.preload = 'auto';
  const silence = URL.createObjectURL(silentWav());

  let context: AudioContext | undefined;
  let source: AudioBufferSourceNode | undefined;
  let clipUrl: string | undefined;
  let elementUnlocked = false;
  /** Goes up with every sound, so that one that is still loading can tell it is no longer wanted. */
  let turn = 0;

  const textOf = (id: ItemId) => plain(course.item(id).lt);
  const recordingOf = (id: ItemId) => recordings.get(normalise(textOf(id)));

  /** Throws in the few browsers without Web Audio. */
  function audioContext(): AudioContext {
    context ??= new AudioContext();
    if (context.state !== 'running') context.resume().catch(() => {});
    return context;
  }

  async function runningContext(): Promise<AudioContext> {
    const audio = audioContext();
    // Outside a tap, resume() can stay pending for ever.
    if (audio.state !== 'running')
      await Promise.race([audio.resume(), new Promise((resolve) => setTimeout(resolve, RESUME_WAIT_MS))]);
    if (audio.state !== 'running') throw new Error(`Sound is ${audio.state}`);
    return audio;
  }

  const loadFile = (hash: string) =>
    remember(files, hash, async () => {
      const response = await fetch(`/recordings/${hash}.mp3`);
      if (!response.ok) throw new Error(`${hash}: ${response.status}`);
      return response.arrayBuffer();
    });
  const decode = (hash: string) =>
    remember(decoded, hash, async () =>
      // A copy, because decoding empties it, and slow playing needs it too.
      audioContext().decodeAudioData((await loadFile(hash)).slice()),
    );
  function forgetOldest() {
    const [oldest] = decoded.keys();
    if (decoded.size > MOST_DECODED && oldest) decoded.delete(oldest);
  }

  /** Phones only allow sound that a tap has started, so taps play a moment of silence both ways. */
  function unlock() {
    try {
      playLikeMedia();
      const audio = audioContext();
      const quiet = audio.createBufferSource();
      quiet.buffer = audio.createBuffer(1, 1, 22050);
      quiet.connect(audio.destination);
      quiet.start();
    } catch {}
    if (elementUnlocked || !element.paused) return;
    element.src = silence;
    element.play().then(
      () => {
        elementUnlocked = true;
      },
      () => {},
    );
  }
  window.addEventListener('click', unlock, true);

  function silencePlaying() {
    source?.stop();
    source = undefined;
    // Pausing the unlocking silence would leave the element locked.
    if (element.src !== silence) element.pause();
    deviceVoice.stop();
  }

  async function playWithWebAudio(hash: string, mine: number) {
    const buffer = await decode(hash);
    forgetOldest();
    const audio = await runningContext();
    if (mine !== turn) return;
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start();
  }

  async function playWithElement(hash: string, mine: number, speed: number) {
    const bytes = await loadFile(hash);
    if (mine !== turn) return;
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    element.src = url;
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = url;
    // A new source goes back to the default speed.
    element.defaultPlaybackRate = speed;
    element.playbackRate = speed;
    element.preservesPitch = true;
    try {
      await element.play();
    } catch (error) {
      if (mine === turn) throw error;
    }
  }

  async function playRecording(hash: string, slow: boolean): Promise<boolean> {
    const mine = turn;
    const withWebAudio = () => playWithWebAudio(hash, mine);
    const withElement = () => playWithElement(hash, mine, slow ? SLOW : 1);
    // Only the element can slow down without lowering the voice. On iPhones it also ignores the ringer switch.
    const ways = slow || isAppleMobile() ? [withElement, withWebAudio] : [withWebAudio, withElement];
    for (const play of ways) {
      try {
        await play();
        return true;
      } catch {}
    }
    // A failure no longer matters when a newer sound has taken over.
    return mine !== turn;
  }

  function stop() {
    turn++;
    silencePlaying();
  }

  return {
    canHear: (id) => !!recordingOf(id) || deviceVoice.available(),
    async say(id, { slow = false } = {}) {
      stop();
      const recording = recordingOf(id);
      return recording
        ? playRecording(recording.hash, slow)
        : deviceVoice.say(textOf(id), DEVICE_VOICE_RATE * (slow ? SLOW : 1));
    },
    playFile(hash) {
      stop();
      return playRecording(hash, false);
    },
    preloadFiles(hashes) {
      for (const hash of hashes) loadFile(hash).catch(() => {});
    },
    saysMore(id) {
      const { says, meaning } = recordingOf(id) ?? {};
      return says && meaning ? { says, meaning } : null;
    },
    effect(name) {
      if (!effectsOn()) return;
      try {
        playEffect(audioContext(), name);
      } catch {}
    },
    preload(ids) {
      const wanted = new Set(ids.flatMap((id) => recordingOf(id)?.hash ?? []));
      for (const hash of wanted) loadFile(hash).catch(() => {});
    },
    stop,
    close() {
      stop();
      window.removeEventListener('click', unlock, true);
      URL.revokeObjectURL(silence);
      context?.close().catch(() => {});
    },
  };
}
