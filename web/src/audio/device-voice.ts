/** The device's own Lithuanian voice, for lines without a clip. Few devices have one. */
export interface DeviceVoice {
  available(): boolean;
  say(text: string, rate: number): Promise<boolean>;
  stop(): void;
}

/** Some browsers accept a line and then neither say it nor report an error. */
const NEVER_STARTED_MS = 3000;

export function createDeviceVoice(): DeviceVoice {
  const speech = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  let voice: SpeechSynthesisVoice | undefined;
  const findVoice = () => {
    voice = speech?.getVoices().find(({ lang }) => /^lt/i.test(lang));
  };
  findVoice();
  // Most browsers load their voices after the page. Old Safari has no such event.
  speech?.addEventListener?.('voiceschanged', findVoice);

  return {
    available: () => !!voice,
    say(text, rate) {
      if (!speech || !voice) return Promise.resolve(false);
      const line = new SpeechSynthesisUtterance(text);
      line.voice = voice;
      line.lang = voice.lang;
      line.rate = rate;
      return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), NEVER_STARTED_MS);
        const settle = (played: boolean) => {
          clearTimeout(timer);
          resolve(played);
        };
        line.onstart = () => settle(true);
        // Being cut off by the next sound isn't a refusal.
        line.onerror = ({ error }) => settle(error === 'canceled' || error === 'interrupted');
        speech.speak(line);
      });
    },
    stop: () => speech?.cancel(),
  };
}
