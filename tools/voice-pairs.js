// For words that still sound wrong from a list: Alice says "Greita mašina. Mašina." and both parts are kept.
// The word alone goes into the course; the whole pair is saved in voice/pairs/ as a spare.
// node tools/voice-pairs.js <max credits> [word word ...]     (pairs are in voice/pairs.json; needs ffmpeg)
const fs = require('node:fs'),
  { execFile, spawnSync } = require('node:child_process');
const VOICE = 'Xb7hH8MSUJpSbSDYk0k2',
  WHO = ['alice', 'george', 'jessica', 'will'],
  P = JSON.parse(fs.readFileSync('voice/pairs.json')),
  budget = +process.argv[2] || 0,
  only = process.argv.slice(3);
const ix = {};
for (const w of WHO) ix[w] = JSON.parse(fs.readFileSync(`voice/${w}/index.json`));
const q = Object.keys(P).filter((k) => (only.length ? only.includes(k) : !ix.alice[k]?.pair)),
  cap = (s) => s[0].toUpperCase() + s.slice(1),
  jobs = [];
const n = Math.ceil(q.length / 4);
for (let i = 0; i < n; i++) {
  const ks = q.slice(Math.round((i * q.length) / n), Math.round(((i + 1) * q.length) / n));
  jobs.push({ ks, text: ks.map((k) => `${P[k]}. ${cap(k)}.`).join(' ') });
}
console.log(
  q.length,
  'words in',
  jobs.length,
  'requests, about',
  jobs.reduce((s, j) => s + j.text.length, 0),
  'credits',
);
if (!budget) process.exit();
fs.mkdirSync('voice/pairs', { recursive: true });
let spent = 0,
  planned = 0,
  stop = '';
function cut(f, n) {
  for (const d of [0.3, 0.25, 0.35, 0.2, 0.4, 0.16]) {
    const o = spawnSync(
        'ffmpeg',
        ['-hide_banner', '-i', f, '-af', `silencedetect=n=-40dB:d=${d}`, '-f', 'null', '-'],
        { encoding: 'utf8' },
      ).stderr,
      m = o.match(/Duration: \d+:(\d+):([\d.]+)/),
      T = m[1] * 60 + +m[2];
    const st = [...o.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]),
      en = [...o.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]),
      seg = [];
    let at = 0;
    st.forEach((x, i) => {
      if (x - at > 0.12) seg.push([at, x]);
      at = en[i] ?? T;
    });
    if (T - at > 0.12) seg.push([at, T]);
    if (seg.length === n)
      return seg.map(([a, b], i) => [
        Math.max(i ? (seg[i - 1][1] + a) / 2 : 0, a - 0.09),
        Math.min(i < n - 1 ? (b + seg[i + 1][0]) / 2 : T, b + 0.16),
      ]);
  }
}
const clip = (f, [a, b], g) =>
  spawnSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    f,
    '-af',
    `atrim=${a}:${b},asetpts=N/SR/TB,afade=t=in:d=0.02,afade=t=out:st=${b - a - 0.08}:d=0.08`,
    '-ac',
    '1',
    '-b:a',
    '64k',
    g,
  ]);
const one = (j, i) =>
  new Promise((r) => {
    const f = `voice/pairs/_${i}.mp3`;
    execFile(
      'curl',
      [
        '-sS',
        '-m',
        '45',
        '-o',
        f,
        '-w',
        '%{http_code} %header{character-cost}',
        '-H',
        'Content-Type: application/json',
        '--data-binary',
        JSON.stringify({ text: j.text, model_id: 'eleven_v4', language_code: 'lt' }),
        `https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`,
      ],
      (e, o) => {
        const [code, cost] = (o || '').trim().split(' ');
        if (code !== '200' || e) {
          stop = `${code} ${fs.existsSync(f) ? fs.readFileSync(f, 'utf8').slice(0, 300) : e}`;
          return r();
        }
        spent += +cost || j.text.length;
        const seg = cut(f, j.ks.length * 2);
        if (!seg) {
          console.log(`COULD NOT CUT (kept as ${f}):`, j.text);
          return r();
        }
        j.ks.forEach((k, x) => {
          let old;
          for (const w of WHO)
            if (ix[w][k]) {
              old = ix[w][k];
              if (w !== 'alice') {
                fs.rmSync(`voice/${w}/${String(old.n).padStart(4, '0')}.mp3`, { force: true });
                delete ix[w][k];
                fs.writeFileSync(`voice/${w}/index.json`, JSON.stringify(ix[w], null, 1));
              }
            }
          const no = ix.alice[k]?.n || Math.max(...Object.values(ix.alice).map((d) => d.n)) + 1;
          clip(f, seg[2 * x], `voice/pairs/${k}.mp3`);
          clip(f, seg[2 * x + 1], `voice/alice/${String(no).padStart(4, '0')}.mp3`);
          ix.alice[k] = { n: no, text: `${cap(k)}.`, book: old?.book, list: true, pair: P[k] };
          console.log(
            k,
            'pair',
            (seg[2 * x][1] - seg[2 * x][0]).toFixed(2),
            's, word',
            (seg[2 * x + 1][1] - seg[2 * x + 1][0]).toFixed(2),
            's',
          );
        });
        fs.writeFileSync('voice/alice/index.json', JSON.stringify(ix.alice, null, 1));
        fs.unlinkSync(f);
        r();
      },
    );
  });
async function main() {
  for (let i = 0; i < jobs.length && !stop; i++) {
    if (planned + jobs[i].text.length > budget) break;
    planned += jobs[i].text.length;
    await one(jobs[i], i);
  }
  console.log('spent', spent, 'credits', stop ? `STOPPED: ${stop}` : '');
  if (stop) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
