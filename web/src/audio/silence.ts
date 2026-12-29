/** A tenth of a second of silence as a WAV file: 8 kHz, mono, 8 bits. */
export function silentWav(): Blob {
  const samples = 800;
  const header = 44;
  const wav = new DataView(new ArrayBuffer(header + samples));
  const text = (at: number, letters: string) =>
    [...letters].forEach((letter, i) => void wav.setUint8(at + i, letter.charCodeAt(0)));
  text(0, 'RIFF');
  wav.setUint32(4, header - 8 + samples, true);
  text(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true); // length of the format part
  wav.setUint16(20, 1, true); // uncompressed
  wav.setUint16(22, 1, true); // channels
  wav.setUint32(24, 8000, true); // samples a second
  wav.setUint32(28, 8000, true); // bytes a second
  wav.setUint16(32, 1, true); // bytes a sample
  wav.setUint16(34, 8, true); // bits a sample
  text(36, 'data');
  wav.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) wav.setUint8(header + i, 128);
  return new Blob([wav.buffer], { type: 'audio/wav' });
}
