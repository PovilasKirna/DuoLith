import { atTheCafe } from '@test/helpers/engine';
import { afterEach, beforeEach, describe, expect, type MockInstance, test, vi } from 'vitest';
import { createSound, type Recording, type Recordings, spokenBy } from '@/audio/sound';
import type { Item } from '@/types';

/* Stand-ins for the parts of the browser that make sound, which jsdom doesn't have. */

const log: string[] = [];
let listening: MockInstance<typeof window.addEventListener>;
const refused = () => Promise.reject(new DOMException('No tap yet', 'NotAllowedError'));
const later = () => new Promise<void>((resolve) => setTimeout(resolve));

class FakeAudio {
  static refuses = false;
  /** When the file isn't a sound. */
  static cannotRead = false;
  static last: FakeAudio;
  src = '';
  paused = true;
  preload = '';
  defaultPlaybackRate = 1;
  playbackRate = 1;
  preservesPitch = false;
  constructor() {
    FakeAudio.last = this;
  }
  play() {
    if (FakeAudio.refuses) return refused();
    if (FakeAudio.cannotRead) return Promise.reject(new DOMException('Not a sound', 'NotSupportedError'));
    this.paused = false;
    log.push(`element ${this.src} x${this.playbackRate}`);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    log.push('element pause');
  }
}

const node = () => ({
  connect: (to: unknown) => to,
  frequency: { value: 0 },
  gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
});
class FakeAudioContext {
  static state = 'running';
  /** Whether a sound comes to its end. */
  static ends = false;
  state = FakeAudioContext.state;
  currentTime = 0;
  destination = {};
  close = async () => void log.push('web closed');
  resume = () => (this.state === 'running' ? Promise.resolve() : new Promise<void>(() => {}));
  createBuffer = () => 'silence';
  createGain = node;
  createOscillator = () => ({ ...node(), start: () => log.push('tone'), stop() {} });
  // Like a real one, it leaves nothing behind in what it was given.
  decodeAudioData = async (bytes: ArrayBuffer) =>
    new TextDecoder().decode(structuredClone(bytes, { transfer: [bytes] }));
  createBufferSource() {
    const source = {
      ...node(),
      buffer: '',
      onended: () => {},
      start: () => {
        if (source.buffer === 'silence') return;
        log.push(`web ${source.buffer}`);
        if (FakeAudioContext.ends) setTimeout(() => source.onended());
      },
      stop: () => log.push(`web stop ${source.buffer}`),
    };
    return source;
  }
}

const files: Record<string, string> = {
  '/recordings/a1.mp3': 'KATE',
  '/recordings/b2.mp3': 'SUO',
  '/recordings/c3.mp3': 'NAMAS',
};
const recording = (hash: string): Recording => ({ hash });
const recordings: Recordings = new Map([
  ['katė', recording('a1')],
  ['šuo', recording('b2')],
  ['namas', { hash: 'c3', says: 'Čia yra namas.', meaning: 'This is a house.' }],
]);
const lines: Record<string, string> = {
  cat: 'katė',
  catDrill: 'kat[ė]',
  dog: 'šuo',
  house: 'namas',
  silent: 'ne',
};
const course = { item: (id: string) => ({ id, lt: lines[id] }) as Item };

const fetched = vi.fn(async (url: string) => new Response(files[url], { status: files[url] ? 200 : 404 }));
const make = (effectsOn = () => true) => createSound({ course, recordings, effectsOn });
const setBrowser = (platform: string, maxTouchPoints: number) => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: maxTouchPoints, configurable: true });
};

beforeEach(() => {
  listening = vi.spyOn(window, 'addEventListener');
  log.length = 0;
  FakeAudio.refuses = false;
  FakeAudio.cannotRead = false;
  FakeAudioContext.state = 'running';
  FakeAudioContext.ends = false;
  fetched.mockClear();
  setBrowser('Linux', 0);
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('fetch', fetched);
  let urls = 0;
  URL.createObjectURL = () => `blob:${urls++}`;
  URL.revokeObjectURL = () => {};
});
afterEach(() => {
  // A sound listens for as long as the app is open, so each test has to end that itself.
  for (const [type, listener] of listening.mock.calls) window.removeEventListener(type, listener, true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('a line and its drill share a recording, which is loaded once', async () => {
  const sound = make();
  expect(await sound.say('cat')).toBe(true);
  expect(await sound.say('dog')).toBe(true);
  expect(await sound.say('catDrill')).toBe(true);
  expect(log.filter((entry) => /^web [A-Z]/.test(entry))).toEqual(['web KATE', 'web SUO', 'web KATE']);
  expect(fetched).toHaveBeenCalledTimes(2);
});

test('iPhones and iPads use the audio element first', async () => {
  setBrowser('MacIntel', 5);
  expect(await make().say('cat')).toBe(true);
  expect(log.at(-1)).toBe('element blob:1 x1');
});

test('the other way is tried when the first one is refused', async () => {
  FakeAudioContext.state = 'suspended';
  expect(await make().say('cat')).toBe(true);
  expect(log.at(-1)).toMatch(/^element/);

  setBrowser('iPhone', 5);
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
  FakeAudioContext.state = 'running';
  FakeAudio.refuses = true;
  expect(await make().say('cat')).toBe(true);
  expect(log.at(-1)).toBe('web KATE');
});

test('says so when the device refuses both ways, and when a file is missing', async () => {
  FakeAudio.refuses = true;
  FakeAudioContext.state = 'suspended';
  expect(await make().say('cat')).toBe(false);

  FakeAudio.refuses = false;
  FakeAudioContext.state = 'running';
  const sound = make();
  fetched.mockImplementationOnce(async () => new Response(null, { status: 500 }));
  fetched.mockImplementationOnce(async () => new Response(null, { status: 500 }));
  expect(await sound.say('cat')).toBe(false);
  expect(await sound.say('cat')).toBe(true);
});

test('slow keeps the pitch, and the next clip is back at normal speed', async () => {
  setBrowser('MacIntel', 5);
  const sound = make();
  await sound.say('cat', { slow: true });
  expect(FakeAudio.last).toMatchObject({ playbackRate: 0.7, defaultPlaybackRate: 0.7, preservesPitch: true });
  await sound.say('cat');
  expect(FakeAudio.last.playbackRate).toBe(1);
});

test('a recording can be heard slowly after it was heard at normal speed', async () => {
  const played: Blob[] = [];
  URL.createObjectURL = (blob: Blob) => `blob:${played.push(blob)}`;
  const sound = make();
  await sound.say('cat');
  await sound.say('cat', { slow: true });
  expect(played.at(-1)?.size).toBe('KATE'.length);
});

describe('a newer sound', () => {
  test('stops the one that is playing, whichever way it plays', async () => {
    const sound = make();
    await sound.say('cat', { slow: true });
    await sound.say('dog');
    await sound.say('cat', { slow: true });
    expect(log.filter((entry) => !entry.startsWith('element blob'))).toEqual([
      'element pause',
      'element pause',
      'web SUO',
      'web stop SUO',
      'element pause',
    ]);
  });

  test('replaces one that is still loading, which is not a refusal', async () => {
    const sound = make();
    const played = await Promise.all([sound.say('cat'), sound.say('dog')]);
    expect(played).toEqual([true, true]);
    expect(log.filter((entry) => entry.startsWith('web'))).toEqual(['web SUO']);
  });

  test('stop keeps a loading clip quiet', async () => {
    const sound = make();
    const saying = sound.say('cat');
    sound.stop();
    await saying;
    expect(log.filter((entry) => entry.startsWith('web'))).toEqual([]);
  });
});

test('taps unlock the element until it has worked once', async () => {
  FakeAudio.refuses = true;
  make();
  document.body.click();
  await later();
  expect(log).toEqual([]);
  FakeAudio.refuses = false;
  document.body.click();
  await later();
  FakeAudio.last.paused = true;
  document.body.click();
  expect(log).toEqual(['element blob:0 x1']);
});

test('once it is closed, it plays no more and taps are not its business', async () => {
  const sound = make();
  document.body.click();
  const loading = sound.say('cat');
  sound.close();
  await loading;
  // Every tap starts a moment of silence while the sound is in use.
  const starts = vi.spyOn(FakeAudioContext.prototype, 'createBufferSource');
  document.body.click();
  expect(starts).not.toHaveBeenCalled();
  expect(log).toContain('web closed');
  expect(log).not.toContain('web KATE');
});

test('effects follow the setting', () => {
  let on = false;
  const sound = make(() => on);
  sound.effect('win');
  expect(log).toEqual([]);
  on = true;
  sound.effect('win');
  expect(log).toEqual(['tone', 'tone', 'tone', 'tone']);
});

test('preload fetches each file once and ignores failures', async () => {
  fetched.mockImplementationOnce(() => Promise.reject(new TypeError('Offline')));
  const sound = make();
  sound.preload(['cat', 'dog', 'silent']);
  await later();
  expect(fetched.mock.calls).toEqual([['/recordings/a1.mp3'], ['/recordings/b2.mp3']]);
});

test('a recording can say more than its line', () => {
  const sound = make();
  expect(sound.saysMore('house')).toEqual({ says: 'Čia yra namas.', meaning: 'This is a house.' });
  expect(sound.saysMore('cat')).toBeNull();
});

describe('lines without a recording', () => {
  type Line = { rate: number; text: string; onstart(): void; onerror(event: { error: string }): void };
  const speak = vi.fn<(line: Line) => void>();
  const withVoice = (lang: string) => {
    vi.stubGlobal('speechSynthesis', { getVoices: () => [{ lang }], speak, cancel() {} });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(public text: string) {}
      },
    );
    return make();
  };

  test('are silent without a Lithuanian voice', async () => {
    const sound = withVoice('en-GB');
    expect(sound.canHear('silent')).toBe(false);
    expect(await sound.say('silent')).toBe(false);
    expect(sound.canHear('cat')).toBe(true);
  });

  test('are read by the device when it has one', async () => {
    speak.mockImplementation((line) => line.onstart());
    const sound = withVoice('lt-LT');
    expect(sound.canHear('silent')).toBe(true);
    expect(await sound.say('silent', { slow: true })).toBe(true);
    expect(speak.mock.lastCall?.[0]).toMatchObject({ text: 'ne', rate: 0.85 * 0.7 });
  });

  test('report a refusal, but not being cut off', async () => {
    const sound = withVoice('lt-LT');
    speak.mockImplementation((line) => line.onerror({ error: 'not-allowed' }));
    expect(await sound.say('silent')).toBe(false);
    speak.mockImplementation((line) => line.onerror({ error: 'canceled' }));
    expect(await sound.say('silent')).toBe(true);
  });
});

test('works without Web Audio', async () => {
  vi.stubGlobal('AudioContext', undefined);
  const sound = make();
  document.body.click();
  sound.effect('tap');
  expect(await sound.say('cat')).toBe(true);
});

test('a file plays by its name, and only what was heard last stays decoded', async () => {
  const sound = make();
  expect(await sound.playFile('a1')).toBe(true);
  expect(log.at(-1)).toBe('web KATE');
  expect(await sound.playFile('not-there')).toBe(false);

  for (let i = 0; i < 100; i++) {
    files[`/recordings/many-${i}.mp3`] = `${i}`;
    await sound.playFile(`many-${i}`);
  }
  // The stand-in for decoding makes a clone each time.
  const decoded = vi.spyOn(globalThis, 'structuredClone');
  await sound.playFile('many-99');
  expect(decoded).not.toHaveBeenCalled();
  await sound.playFile('a1');
  expect(decoded).toHaveBeenCalledOnce();
});

describe('a talk', () => {
  const item = () => atTheCafe;
  const usual = (voice: string, hash: string, says: string | null = null): Recording => ({
    hash,
    voice,
    says,
  });
  const inText = new Map([
    ['ko norėtumėte', usual('jessica', 'jessica')],
    ['norėčiau arbatos', usual('rima', 'b2')],
    ['su pienu ar be pieno', usual('zilvinas', 'c3')],
    ['be pieno prašau', usual('rima', 'a1')],
  ]);
  const chosen = new Map([[spokenBy('zilvinas', 'ko norėtumėte'), 'a1']]);
  const makeTalk = (recordings: Recordings = inText, voiceRecordings = chosen) =>
    createSound({ course: { item }, recordings, voiceRecordings, effectsOn: () => true });

  test('plays what was chosen for a voice, or else what the text plays everywhere in that voice', () => {
    expect(makeTalk().linesOf(atTheCafe.id)).toEqual(['a1', 'b2', 'c3', 'a1']);
    expect(makeTalk().canHear(atTheCafe.id)).toBe(true);
  });

  test('can’t be heard when a line has no recording in its voice, also with a voice in the device', () => {
    vi.stubGlobal('speechSynthesis', { getVoices: () => [{ lang: 'lt-LT' }], cancel() {} });
    const sound = makeTalk(inText, new Map());
    expect(sound.linesOf(atTheCafe.id)).toEqual([null, 'b2', 'c3', 'a1']);
    expect(sound.canHear(atTheCafe.id)).toBe(false);
  });

  test('passes over a recording that says more than the line', () => {
    const more = new Map(inText).set('be pieno prašau', usual('rima', 'a1', 'Arbatos be pieno, prašau.'));
    expect(makeTalk(more).linesOf(atTheCafe.id)[3]).toBeNull();
    const untold = new Map(inText).set('be pieno prašau', { ...usual('rima', 'a1'), way: 'sentence' });
    expect(makeTalk(untold).linesOf(atTheCafe.id)[3]).toBeNull();
  });

  test('loads its recordings with those of the lesson', () => {
    makeTalk().preload([atTheCafe.id]);
    expect(fetched.mock.calls.flat()).toEqual(['a1', 'b2', 'c3'].map((hash) => `/recordings/${hash}.mp3`));
  });

  test('its lines play after each other', async () => {
    FakeAudioContext.ends = true;
    const onLine = vi.fn();
    expect(await makeTalk().playLines(['a1', 'b2', 'c3'], { onLine })).toBe('played');
    expect(log.filter((entry) => /^web [A-Z]/.test(entry))).toEqual(['web KATE', 'web SUO', 'web NAMAS']);
    expect(onLine.mock.calls).toEqual([[0], [1], [2]]);
  });

  test('another sound stops it', async () => {
    const sound = makeTalk();
    const talk = sound.playLines(['a1', 'b2']);
    await later();
    await sound.playFile('c3');
    expect(await talk).toBe('played');
    expect(log.filter((entry) => /^web [A-Z]/.test(entry))).toEqual(['web KATE', 'web NAMAS']);
  });

  test('says when the device refuses, and plays nothing when a line doesn’t load', async () => {
    const onLine = vi.fn();
    expect(await makeTalk().playLines(['a1', 'not-there'], { onLine })).toBe('missing');
    expect(onLine).not.toHaveBeenCalled();
    FakeAudio.refuses = true;
    FakeAudioContext.state = 'suspended';
    expect(await makeTalk().playLines(['a1', 'b2'])).toBe('refused');
  });

  test('a file that isn’t a sound is missing, because another tap wouldn’t help', async () => {
    class CannotDecode extends FakeAudioContext {
      override decodeAudioData = () => Promise.reject(new DOMException('Not a sound', 'EncodingError'));
    }
    vi.stubGlobal('AudioContext', CannotDecode);
    FakeAudio.cannotRead = true;
    expect(await makeTalk().playLines(['a1'])).toBe('missing');
    FakeAudio.refuses = true;
    expect(await makeTalk().playLines(['a1'])).toBe('refused');
  });
});
