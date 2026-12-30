/* Makes docs/media/promo.mp4 from film.js and mix.py. Needs ffmpeg, Python with numpy, and `npm run content` first.
   node tools/film/render.js            the whole film
   node tools/film/render.js 4.5,12.9   single pictures, to check a change */
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('@playwright/test');

const root = path.join(__dirname, '../..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
const base64 = (file) => fs.readFileSync(path.join(root, file), 'base64');
const screen = (name) => `data:image/png;base64,${base64(`tools/film/screens/${name}.png`)}`;
const font = (set) =>
  `url(data:font/woff2;base64,${base64(`node_modules/@fontsource-variable/lexend/files/lexend-${set}-wght-normal.woff2`)})`;
const art = JSON.parse(fs.readFileSync(path.join(root, 'web/src/content/art.json')));
const drawings = Object.fromEntries(['w-kate', 'w-obuolys', 'w-saule'].map((id) => [id, art[id]]));

/* The phone shows real screens, 390 x 844, at 79%. The answer's panel is a picture of its own, so that it can slide in. */
const SCALE = 0.79,
  width = 390 * SCALE,
  height = 844 * SCALE,
  panel = 255 * SCALE;
const page = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Lexend;font-weight:100 900;src:${font('latin')}}
@font-face{font-family:Lexend;font-weight:100 900;src:${font('latin-ext')};unicode-range:U+0100-02BA}
body{margin:0}
#film{position:relative;width:1280px;height:720px;overflow:hidden;font-family:Lexend;color:#26242b}
#film>div{position:absolute;inset:0}
#phone{inset:auto!important;left:838px!important;top:0!important;width:${width}px;height:${height}px;border:10px solid #1b1922;border-radius:50px;background:#fff;box-shadow:0 14px 0 #532e80}
#scr{position:absolute;inset:0;border-radius:40px;overflow:hidden}
#scr img{position:absolute;left:0;top:0;width:${width}px;height:${height}px}
#ans{clip-path:inset(0 0 ${panel}px 0)}
#blank,#panel{position:absolute;left:0;bottom:0;width:100%;height:${panel}px;overflow:hidden}
#blank{background:#fff}#panel img{top:auto;bottom:0}</style>
<div id="film"><div id="dyn"></div><div id="phone"><div id="scr"><img src="${screen('q')}" alt=""><img id="sel" src="${screen('sel')}" alt="">
<div id="blank"></div><img id="ans" src="${screen('a')}" alt=""><div id="panel"><img src="${screen('a')}" alt=""></div></div></div><div id="top"></div></div>
<script>const ART=${JSON.stringify(drawings)};${fs.readFileSync(path.join(__dirname, 'film.js'), 'utf8')}</script>`;

const FPS = 30,
  FRAMES = 32 * FPS,
  PAGES = 4;

async function open(browser, deviceScaleFactor) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor });
  await tab.setContent(page);
  await tab.evaluate(() =>
    Promise.all([
      document.fonts.load('800 20px Lexend', 'aė'),
      ...[...document.images].map((i) => i.decode()),
    ]),
  );
  return tab;
}

void (async () => {
  const browser = await chromium.launch();
  const times = process.argv[2]?.split(',');
  if (times) {
    const tab = await open(browser, 1);
    for (const t of times) {
      await tab.evaluate((at) => frame(at), Number(t));
      await tab.screenshot({ path: `${out}/${t}.png` });
      console.log(`${out}/${t}.png`);
    }
    return browser.close();
  }
  await Promise.all(
    Array.from({ length: PAGES }, async (_, first) => {
      const tab = await open(browser, 1.5);
      for (let i = first; i < FRAMES; i += PAGES) {
        await tab.evaluate((at) => frame(at), i / FPS);
        await tab.screenshot({ path: `${out}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 96 });
      }
    }),
  );
  await browser.close();
  const run = (command, ...args) => execFileSync(command, args, { cwd: root, stdio: 'inherit' });
  run('python3', 'tools/film/mix.py', `${out}/mix.raw`);
  run(
    'ffmpeg',
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    String(FPS),
    '-i',
    `${out}/%05d.jpg`,
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-i',
    `${out}/mix.raw`,
    '-af',
    'loudnorm=I=-16:TP=-2:LRA=11',
    '-vf',
    'format=yuv420p',
    '-c:v',
    'libx264',
    '-crf',
    '20',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '48000',
    '-t',
    '32',
    '-movflags',
    '+faststart',
    'docs/media/promo.mp4',
  );
  fs.rmSync(out, { recursive: true });
})();
