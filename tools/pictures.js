/* Makes the README's pictures from their boards in docs/design/canvas, and the site's icons. Needs ffmpeg.
   node tools/pictures.js           all of them
   node tools/pictures.js banner    only the ones with that in their name */
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('@playwright/test');

const root = path.join(__dirname, '..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const boards = {
  'docs/media/banner.webp': 'MarketBanner',
  'docs/media/banner-dark.webp': 'MarketBannerDark',
  'docs/media/endings.webp': 'MarketEndings',
  'docs/media/lesson.webp': 'MarketLesson',
  'docs/media/voice.webp': 'MarketVoice',
  'docs/media/levels.webp': 'MarketLevels',
  'docs/media/engine.webp': 'MarketEngine',
  // Without the pixels for sharp screens: sites that show a link want a small file.
  'web/public/social.png': 'MarketSocial',
};
/** A phone cuts its own corners from the large one, so that has none. */
const icons = {
  'web/public/icon-32.png': { from: 'web/public/icon.svg', size: 32 },
  'web/public/apple-touch-icon.png': { from: 'docs/media/icon.svg', size: 180, isSquare: true },
  'web/public/icon-192.png': { from: 'docs/media/icon.svg', size: 192 },
  'web/public/icon-512.png': { from: 'docs/media/icon.svg', size: 512 },
};

const font = (set, range = '') => {
  const file = `node_modules/@fontsource-variable/lexend/files/lexend-${set}-wght-normal.woff2`;
  const data = fs.readFileSync(path.join(root, file), 'base64');
  return `@font-face{font-family:Lexend;font-weight:100 900;src:url(data:font/woff2;base64,${data});${range}}`;
};
const fonts = font('latin') + font('latin-ext', 'unicode-range:U+0100-02BA');

function boardPage(name) {
  const board = read(`docs/design/canvas/${name}.dc.html`);
  const [, width, height] = board.match(/"width":(\d+),"height":(\d+)/);
  const html = board.split('</helmet>')[1].split('</x-dc>')[0];
  return { html, width: +width, height: +height };
}

function iconPage({ from, size, isSquare }) {
  const svg = isSquare ? read(from).replace(/ rx="[^"]*"/, '') : read(from);
  return { html: svg.replace('<svg', `<svg width="${size}" height="${size}"`), width: size, height: size };
}

async function draw(browser, file, { html, width, height }) {
  const isPng = file.endsWith('.png');
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: isPng ? 1 : 2 });
  await page.setContent(`<style>${fonts}body{margin:0}svg{display:block}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  const picture = isPng ? path.join(root, file) : path.join(out, 'picture.png');
  await page.screenshot({ path: picture, omitBackground: true });
  await page.close();
  if (isPng) return;
  const webp = ['-c:v', 'libwebp', '-quality', '88', path.join(root, file)];
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', picture, ...webp]);
}

(async () => {
  const wanted = process.argv[2] ?? '';
  const browser = await chromium.launch();
  try {
    for (const [file, name] of Object.entries(boards))
      if (file.includes(wanted)) await draw(browser, file, boardPage(name));
    for (const [file, icon] of Object.entries(icons))
      if (file.includes(wanted)) await draw(browser, file, iconPage(icon));
  } finally {
    await browser.close();
    fs.rmSync(out, { recursive: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
