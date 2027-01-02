// Speaks course lines with ElevenLabs. The key is added by the network, never stored here.
// node tools/voice.js <books, e.g. 1-3> <max credits this run> [redo-words]
// Single words sound wrong when spoken alone, so they are read in lists of about six and cut apart at the pauses (needs ffmpeg).
// "redo-words" also remakes words that were not made from a list.
// Four speakers take turns; lines whose words show the speaker's gender go to a matching voice.
// Lines already made are skipped, so it can be stopped and run again.
const vm = require('node:vm'),
  fs = require('node:fs'),
  { execFile, spawnSync } = require('node:child_process'),
  { readRecordings } = require('./course-files.js'),
  c = {};
vm.createContext(c);
vm.runInContext(`${fs.readFileSync('app/course.js', 'utf8')};globalThis.r=[ITEMS,BOOKS]`, c);
const WHO = [
    ['alice', 'Xb7hH8MSUJpSbSDYk0k2', 'f'],
    ['george', 'JBFqnCBsd6RMkjVDRZzb', 'm'],
    ['jessica', 'cgSgspJ2msm6clMCkdW9', 'f'],
    ['will', 'bIHbv24MWmeRgasZH58o', 'm'],
  ],
  MODEL = 'eleven_v4';
const F = /^(aš panaši|aš esu ona|mano vardas ona|norėčiau būti gydytoja)/,
  M = /^(aš panašus|esu drąsus|kartais būnu liūdnas|kada nors tapsiu muzikantu)/;
const key = (s) =>
  s
    .replace(/[[\]]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const say = (s) => {
  s = s.replace(/[[\]]/g, '');
  s = s[0].toUpperCase() + s.slice(1);
  return /[.!?…]$/.test(s) ? s : `${s}.`;
};
const [I, B] = c.r,
  m = new Map(I.map((i) => [i.id, i])),
  [a, b] = (process.argv[2] || '1').split('-').map(Number),
  budget = +process.argv[3] || 0,
  redo = process.argv[4] === 'redo-words';
const file = (w) => `voice/${w}/index.json`,
  done = {},
  seen = new Set();
for (const [w] of WHO) {
  fs.mkdirSync(`voice/${w}`, { recursive: true });
  done[w] = fs.existsSync(file(w)) ? JSON.parse(fs.readFileSync(file(w))) : {};
  for (const x of Object.values(done[w]))
    if (!(redo && !key(x.text).includes(' ') && !x.list)) seen.add(key(x.text));
}
// Rima's clips and those from the admin panel are only on the course's list. That a text has one is enough to skip it.
for (const [text, { voice }] of Object.entries(readRecordings('.')))
  if (!WHO.some(([w]) => w === voice)) seen.add(key(text));
const todo = [],
  met = new Set();
let turn = 0;
B.forEach((bk, n) => {
  for (const t of bk.t)
    for (const id of [...t.ls, ...(t.pr || [])].flat()) {
      // Each person in a talk has a voice of their own, and those recordings are made in the panel.
      if (m.get(id).k === 's') continue;
      const lt = m.get(id).lt,
        k = key(lt);
      if (met.has(k)) continue;
      met.add(k);
      let w = turn++ % 4;
      const g = F.test(k) ? 'f' : M.test(k) ? 'm' : 0;
      if (g && WHO[w][2] !== g) w = (w + 1) % 4;
      if (!seen.has(k) && n + 1 >= a && n + 1 <= (b || a)) todo.push({ k, text: say(lt), book: n + 1, w });
    }
});
const jobs = [];
for (const x of todo) if (x.k.includes(' ')) jobs.push({ w: x.w, xs: [x] });
WHO.forEach((_, w) => {
  const q = todo.filter((x) => x.w === w && !x.k.includes(' ')),
    n = Math.max(1, Math.round(q.length / 6));
  for (let i = 0; q.length && i < n; i++)
    jobs.push({
      w,
      list: true,
      xs: q.slice(Math.round((i * q.length) / n), Math.round(((i + 1) * q.length) / n)),
    });
});
for (const j of jobs) j.text = j.xs.map((x) => x.text).join(' ');
console.log(
  todo.length,
  'lines to make in',
  jobs.length,
  'requests, about',
  jobs.reduce((s, j) => s + j.text.length, 0),
  'credits;',
  WHO.map((w, i) => `${w[0]} ${todo.filter((x) => x.w === i).length}`).join(', '),
);
if (!budget) process.exit();
const next = {};
for (const [w] of WHO) next[w] = Math.max(0, ...Object.values(done[w]).map((d) => d.n)) + 1;
let spent = 0,
  planned = 0,
  made = 0,
  stop = '';
const odd = [],
  end = Date.now() + (+process.env.SECS || 50) * 1000;
const save = (w, x, file0, extra) => {
  const no = done[w][x.k]?.n || next[w]++;
  fs.renameSync(file0, `voice/${w}/${String(no).padStart(4, '0')}.mp3`);
  done[w][x.k] = { n: no, text: x.text, book: x.book, ...extra };
  made++;
  fs.writeFileSync(file(w), JSON.stringify(done[w], null, 1));
};
// Finds the spoken stretches between pauses; tries stricter and looser pauses until there is one stretch per word.
function cut(f, n) {
  for (const d of [0.3, 0.25, 0.35, 0.2, 0.4, 0.16]) {
    const o = spawnSync(
        'ffmpeg',
        ['-hide_banner', '-i', f, '-af', `silencedetect=n=-40dB:d=${d}`, '-f', 'null', '-'],
        { encoding: 'utf8' },
      ).stderr,
      len = o.match(/Duration: \d+:(\d+):([\d.]+)/),
      T = len[1] * 60 + +len[2];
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
const one = (j) =>
  new Promise((r) => {
    const [w, vid] = WHO[j.w],
      f = `voice/${w}/new-${j.xs[0].k.replace(/\s/g, '-').slice(0, 30)}.mp3`;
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
        JSON.stringify({ text: j.text, model_id: MODEL, language_code: 'lt' }),
        `https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_${j.list ? 128 : 64}`,
      ],
      (e, o) => {
        const [code, cost] = (o || '').trim().split(' ');
        if (code === '200' && !e) {
          spent += +cost || j.text.length;
          if (!j.list) save(w, j.xs[0], f);
          else {
            const seg = cut(f, j.xs.length);
            if (!seg) {
              odd.push(`${w}: ${j.text}`);
              fs.mkdirSync('voice/uncut', { recursive: true });
              fs.renameSync(f, `voice/uncut/${w}-${f.split('new-')[1]}`);
            } else {
              j.xs.forEach((x, i) => {
                const [a, b] = seg[i],
                  g = `${f + i}.mp3`;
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
                save(w, x, g, { list: true });
              });
              fs.unlinkSync(f);
            }
          }
        } else {
          stop = `${code} ${fs.existsSync(f) ? fs.readFileSync(f, 'utf8').slice(0, 300) : e}`;
          try {
            fs.unlinkSync(f);
          } catch {}
        }
        r();
      },
    );
  });
async function main() {
  const q = [...jobs];
  await Promise.all(
    [0, 1].map(async () => {
      while (q.length && !stop && Date.now() < end && planned + q[0].text.length <= budget) {
        planned += q[0].text.length;
        await one(q.shift());
      }
    }),
  );
  console.log(
    'made',
    made,
    'spent',
    spent,
    'credits; left',
    todo.length - made,
    odd.length ? `COULD NOT CUT:\n${odd.join('\n')}` : '',
    stop ? `STOPPED: ${stop}` : '',
  );
  if (stop) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
