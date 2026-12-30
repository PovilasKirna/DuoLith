/* The promo film. frame(t) draws the picture at t seconds, so every render is the same. 1280 x 720 units.
   Runs in the page that render.js opens. The stork and the landscape copy web/src/ui/Stork.tsx and Welcome.tsx. */
const W = 1280,
  H = 720,
  END = 32;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const p = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const out = (k) => 1 - (1 - k) ** 3,
  io = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
  inn = (k) => k ** 3;
const back = (k) => {
  const c = 1.9;
  return k <= 0 ? 0 : k >= 1 ? 1 : 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
};
const pop = (t, a, d = 0.42) => back(p(t, a, a + d));
const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const talk = (t, from, to) =>
  t < from || t > to
    ? 0
    : Math.abs(Math.sin((t - from) * 15)) * clamp((t - from) / 0.06) * clamp((to - t) / 0.08);

/* Gandrius with joints: flap turns a raised wing, beak opens 0 to 1. */
function stork({
  flap = null,
  beak = 0,
  happy = false,
  blink = false,
  legs = 0,
  neck = 0,
  wing = '#26252b',
  hideLegs = false,
} = {}) {
  const B = '#F5EFE6',
    eye = happy
      ? `<path d="M139 56q10-13 21 0" fill="none" stroke="#25242B" stroke-width="6" stroke-linecap="round"/>`
      : blink
        ? `<path d="M141 54h18" stroke="#25242B" stroke-width="4" stroke-linecap="round"/>`
        : `<circle cx="150" cy="54" r="9" fill="#25242B"/><circle cx="153" cy="51" r="3" fill="#fff"/>`;
  return `${hideLegs ? '' : `<g transform="rotate(${legs} 114 188)"><path d="M100 186v58h22M128 188v56h22" fill="none" stroke="#F0532D" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>`}
<path d="M48 154c0-34 34-50 68-46 34 3 52 24 46 52-5 26-32 38-62 36-32-2-52-18-52-42z" fill="${B}"/><path d="M54 172c8 16 26 23 46 24 30 2 57-10 62-36-14 16-60 26-108 12z" fill="#D9D0C3"/>
<g transform="rotate(${neck} 138 140)"><path d="M138 140c10-22-2-44 10-78" fill="none" stroke="${B}" stroke-width="44" stroke-linecap="round"/><circle cx="150" cy="56" r="32" fill="${B}"/>
<path d="M118 100q22 12 45 2" fill="none" stroke="#FFC933" stroke-width="8"/><path d="M118 108q22 12 45 2" fill="none" stroke="#2E9B54" stroke-width="8"/><path d="M118 116q22 12 46 2" fill="none" stroke="#D93A3A" stroke-width="8"/>
<g transform="rotate(${beak * 13} 172 60)"><path d="M174 62l60 9c3 2 2 3-1 3l-60 4z" fill="#C23A18"/></g><g transform="rotate(${-beak * 24} 172 60)"><path d="M172 44l62 22c6 3 5 8-1 8l-61 2z" fill="#F0532D"/></g>${eye}</g>
${flap === null ? `<path d="M116 126c-20-18-62-10-74 20L20 176c-4 6 1 10 7 8l12-4-5 8c-3 6 3 9 8 6 40-10 70-30 74-68z" fill="${wing}"/>` : `<g transform="rotate(${flap} 108 138)"><path d="M104 122C88 96 62 74 26 62c-6-2-9 4-5 8l13 11-17-2c-6-1-8 6-3 9l17 8-13 2c-6 1-6 8 0 10 28 10 62 22 90 40z" fill="${wing}"/></g>`}`;
}
const cloud = (x, y, s, o = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" opacity="${o}" fill="#fff" d="M0 46a22 22 0 0 1 24-22 30 30 0 0 1 56 4 20 20 0 0 1 4 40H18A20 20 0 0 1 0 46z"/>`;
const house = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M6 24L32 2l26 22v36H6z" fill="#C9542F"/><path d="M0 28L32 0l32 28-6 6-26-22L6 34z" fill="#6B3E22"/><path d="M26 38h12v22H26z" fill="#FFE3A6"/></g>`;
const tree = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0h6v-20h-6z" fill="#5E3D27"/><ellipse cy="-42" rx="20" ry="28" fill="#4FA356"/><path d="M0-70a20 28 0 0 1 0 56z" fill="#3f8b46"/></g>`;
const pine = (x, y, s, c) =>
  `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0-80l22 34H12l18 28H4V0h-8v-18h-26l18-28h-10z"/>`;
const nest = (tilt = 0) =>
  `<path d="M186 330h20v900h-20z" fill="#7A5236"/><path d="M196 330h10v900h-10z" fill="#5E3D27"/><g transform="rotate(${tilt} 196 330)"><path d="M116 310c8 34 152 34 160 0z" fill="#8A5F3C"/><path d="M108 306l60 20M284 306l-64 22M126 322l80-8M270 320l-90-8" stroke="#5E3D27" stroke-width="6" stroke-linecap="round"/></g>`;
const svg = (b) =>
  `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="position:absolute;inset:0;display:block">${b}</svg>`;
const pic = (id, x, y, s, r = 0) =>
  `<svg viewBox="0 0 120 120" width="${s}" height="${s}" style="position:absolute;left:${x - s / 2}px;top:${y - s / 2}px;overflow:visible;transform:rotate(${r}deg)">${ART[id]}</svg>`;
const text = (x, y, size, color, s, extra = '') =>
  `<div style="position:absolute;left:${x}px;top:${y}px;font-size:${size}px;line-height:1.04;color:${color};white-space:nowrap;${extra}">${s}</div>`;
const H1 = 'font-weight:800;letter-spacing:-.035em;';
/* A line of words that rise into place one after another. */
const rise = (t, at, words, gap = 0.09) =>
  words
    .map((w, i) => {
      const k = out(p(t, at + i * gap, at + i * gap + 0.4));
      return w === '\n'
        ? '<br>'
        : `<span style="display:inline-block;transform:translateY(${(1 - k) * 0.6}em);opacity:${k}">${w}</span>`;
    })
    .join(' ');

function field(t) {
  const sun = out(p(t, 0, 2.6)),
    cy = lerp(640, 300, sun);
  const fly = p(t, 0.35, 2.2),
    k = out(fly),
    land = t - 2.2;
  const sq = land > 0 ? Math.exp(-land * 7) * Math.sin(land * 22) : 0;
  const nx = 712,
    ny = 74,
    S = 1.42;
  const px = lerp(-520, 0, k),
    py = lerp(-90, 0, io(fly)) - Math.sin(fly * Math.PI) * 46;
  const flying = fly < 1;
  const flap = flying
    ? Math.sin(t * 17) * 32 * (1 - fly * 0.35) - 4
    : land < 0.4
      ? lerp(-10, 40, p(land, 0, 0.4))
      : null;
  const say = t > 3.15 && t < 4.1,
    clat = t > 2.55 && t < 3.05;
  const beak = clat ? (Math.sin(t * 75) > 0 ? 0.55 : 0) : talk(t, 3.2, 4);
  const hop = t > 5.2 ? Math.abs(Math.sin(p(t, 5.25, 5.95) * Math.PI * 2)) * -12 : 0;
  const b = pop(t, 3.1, 0.4) * (1 - inn(p(t, 4.9, 5.1)));
  return (
    svg(`<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9d9f8"/><stop offset="1" stop-color="#e9f5fc"/></linearGradient></defs><path d="M0 0h1280v720H0z" fill="#ffdf9e"/><path d="M0 0h1280v720H0z" fill="url(#sk)" opacity="${lerp(0.25, 1, sun)}"/>
 <circle cx="1010" cy="${cy}" r="206" fill="#FFB81C"/><circle cx="1010" cy="${cy}" r="166" fill="#ffc642"/>
 ${cloud(1110 + t * 5, 240, 1.8)}${cloud(400 + t * 8, 52, 1.25)}${cloud(150 + t * 6, 104, 0.8, 0.85)}
 <path d="M0 540c140-56 260-40 400-6s300 10 420-26 300-20 460 26v186H0z" fill="#b5dd9f"/>${[540, 572, 600, 634, 1130, 1160, 1196, 1226, 1258].map((x, i) => pine(x, 544 - (i % 2) * 8 - (x > 1000 ? 16 : 0), 0.62 + (i % 3) * 0.12, '#86bd78')).join('')}
 <path d="M0 590c160-52 330-34 500-4s330 4 470-22 210-16 310 10v146H0z" fill="#8CCB74"/>${house(1146, 522, 1.15)}${tree(1120, 590, 0.95)}${tree(700, 594, 0.8)}${tree(738, 598, 1.05)}
 <path d="M0 662c200-44 380-24 560 0s420 14 720-26v84H0z" fill="#4FA356"/>
 <g transform="translate(${nx} ${ny}) scale(${S})">${nest(sq * 3)}<g transform="translate(${84 + (px / S) * 1.0} ${76 + py / S + hop + sq * 3}) scale(.908) translate(120 248) scale(${1 + sq * 0.07} ${1 - sq * 0.09}) rotate(${flying ? lerp(14, 0, fly) : 0}) translate(-120 -248)">${stork({ flap: t > 5.2 && t < 5.95 ? Math.sin(t * 26) * 22 : flap, beak, legs: flying ? lerp(74, 0, inn(p(fly, 0.5, 1))) : 0, happy: t > 5.2, blink: t > 4.5 && t < 4.6 })}</g></g>`) +
    `<div style="position:absolute;left:596px;top:132px;transform-origin:100% 80%;transform:scale(${b});opacity:${b > 0 ? 1 : 0};background:#fff;border-radius:30px;padding:20px 32px 22px;box-shadow:0 7px 0 #d3cfd8;text-align:center"><div style="font-size:58px;line-height:1;font-weight:800;letter-spacing:-.03em">Labas!</div><div style="font-size:26px;color:#66636d;margin-top:8px">Hi!</div><svg width="40" height="40" style="position:absolute;right:-26px;bottom:34px" viewBox="0 0 40 40"><path d="M0 0l38 22L0 32z" fill="#fff"/></svg></div>` +
    text(72, 196, 96, '#26242b', rise(t, 4.05, ['Learn', '\n', 'Lithuanian'], 0.12), H1)
  );
}
function amber(t0) {
  const t = t0,
    forms = [
      [6.9, 'ė', 'Graži katė.', 'A beautiful cat.'],
      [9.4, 'ę', 'Aš matau katę.', 'I see a cat.'],
      [11.9, 'ės', 'Trys katės.', 'Three cats.'],
    ];
  let i = 0;
  forms.forEach((f, n) => {
    if (t >= f[0]) i = n;
  });
  const f = forms[i],
    a = f[0];
  const k = pop(t, a + (i ? 0 : 0.1), 0.4),
    gone = i < 2 ? 0 : 0;
  const sun = 6 * t;
  const rays = Array.from(
    { length: 16 },
    (_, n) =>
      `<path transform="rotate(${n * 22.5 + sun} 960 360)" d="M960 360L900 -760h120z" fill="#ffc642"/>`,
  ).join('');
  const bob = Math.sin(t * Math.PI * 2) * 5;
  const catPop = i === 0 ? pop(t, 6.95, 0.45) : 1,
    look = i === 1 ? pop(t, a, 0.5) : 0;
  const cats =
    i === 2
      ? pic(
          'w-kate',
          785,
          430 + Math.abs(Math.sin((t + 0.2) * Math.PI * 2)) * -12,
          250 * pop(t, a + 0.05),
          -5,
        ) +
        pic(
          'w-kate',
          1135,
          430 + Math.abs(Math.sin((t + 0.4) * Math.PI * 2)) * -12,
          250 * pop(t, a + 0.17),
          5,
        ) +
        pic(
          'w-kate',
          960,
          370 + Math.abs(Math.sin(t * Math.PI * 2)) * -14,
          lerp(400, 330, out(p(t, a, a + 0.3))),
        )
      : pic(
          'w-kate',
          960,
          370 + bob,
          (i === 1 ? lerp(400, 430, look) : 400) * catPop,
          i === 1 ? Math.sin(t * 5) * 2 : 0,
        );
  return `<div style="position:absolute;inset:0;background:#FFB81C;color:#27242b">${svg(rays + `<circle cx="960" cy="370" r="${250 * catPop}" fill="#fff1d1"/>`)}${cats}
${text(80, 84, 54, '#27242b', rise(t, 7.0, ['One', 'cat,']) + ' ' + rise(t, 11.9, ['three', 'endings.']), H1)}
<div style="position:absolute;left:76px;top:212px;font-size:220px;line-height:1.1;${H1}white-space:nowrap;opacity:${out(p(t, 6.85, 7.05))}">kat<span style="display:inline-block;color:#0c5492;transform-origin:0 80%;transform:translateY(${(1 - k) * -70}px) scale(${lerp(0.5, 1, k)})">${f[1]}</span></div>
${text(84, 484, 50, '#27242b', rise(t, a + 0.3, f[2].split(' ')), 'font-weight:700;letter-spacing:-.02em;')}
${text(84, 552, 34, '#27242b', rise(t, a + 0.55, [f[3]]), 'font-weight:500;')}</div>`;
}
/* The phone is real app screens. Its place, and the picture inside, for the persistent layer. */
const PS = 0.79,
  PX = 838,
  PY = 28;
function phone(t) {
  const y = lerp(780, 0, back(p(t, 14.35, 14.95)));
  const tap1 = t > 15.75,
    wrong = p(t, 16.5, 16.85);
  return {
    y: PY + y,
    show: t > 14.3 && t < 21.6,
    sel: tap1 ? 1 : 0,
    ans: t >= 16.5 ? 1 : 0,
    panel: out(wrong),
    shake: t > 16.5 && t < 17 ? Math.sin((t - 16.5) * 52) * 9 * (1 - p(t, 16.5, 17)) : 0,
  };
}
function purple(t) {
  const w = t > 17.35;
  return `<div style="position:absolute;inset:0;background:#7440b0;color:#fff">${svg(`<circle cx="994" cy="360" r="${430 * out(p(t, 14, 14.8))}" fill="#8350bf"/><circle cx="994" cy="360" r="${280 * out(p(t, 14.1, 15))}" fill="#9463cd"/>`)}
${text(80, 120, 84, '#fff', rise(t, 14.7, ['Get', 'it', 'wrong.']), H1)}${text(80, 214, 84, '#fff', rise(t, 17.35, ['Find', 'out', 'why.']), H1)}
<div style="position:absolute;left:80px;top:352px;display:flex;align-items:baseline;gap:26px;font-size:78px;${H1}line-height:1.1">
<span style="display:inline-block;position:relative;opacity:${out(p(t, 17.95, 18.2))}">stal<span style="color:#ffb9ae">as</span><span style="position:absolute;left:-6px;top:54%;height:8px;border-radius:4px;background:#ffb9ae;width:${p(t, 18.55, 18.8) * 106}%"></span></span>
<span style="display:inline-block;transform:scale(${pop(t, 18.85)});opacity:${t > 18.85 ? 1 : 0}">stal<span style="color:#FFD36B">o</span></span></div>
${text(84, 476, 34, '#fff', rise(t, 19.1, ['After', 'ant', '(on),', 'use', 'the', 'genitive.'], 0.06).replace('>ant<', ' lang="lt"><b style="color:#FFD36B">ant</b><'), 'font-weight:500;')}</div>`;
}
function touch(t) {
  const pts = [
    [14.95, 1180, 800],
    [15.6, PX + 10 + 316 * PS, PY + 10 + 682 * PS],
    [15.95, PX + 10 + 316 * PS, PY + 10 + 682 * PS],
    [16.35, PX + 10 + 195 * PS, PY + 10 + 790 * PS],
    [16.6, PX + 10 + 195 * PS, PY + 10 + 790 * PS],
    [17.1, 1260, 820],
  ];
  if (t < 14.95 || t > 17.1) return '';
  let n = 0;
  while (n < pts.length - 2 && t > pts[n + 1][0]) n++;
  const a = pts[n],
    b = pts[n + 1],
    k = io(p(t, a[0], b[0]));
  const x = lerp(a[1], b[1], k),
    y = lerp(a[2], b[2], k);
  const hit = [15.72, 16.45].map((h) => p(t, h, h + 0.35));
  const press = [15.72, 16.45].some((h) => Math.abs(t - h) < 0.09) ? 0.82 : 1;
  return svg(
    hit
      .map((h, i) =>
        h > 0 && h < 1
          ? `<circle cx="${i ? pts[3][1] : pts[1][1]}" cy="${i ? pts[3][2] : pts[1][2]}" r="${20 + 50 * h}" fill="none" stroke="#1272c2" stroke-width="${6 * (1 - h)}"/>`
          : '',
      )
      .join('') +
      `<circle cx="${x}" cy="${y}" r="${24 * press}" fill="#26242b" opacity=".32"/><circle cx="${x}" cy="${y}" r="${24 * press}" fill="none" stroke="#fff" stroke-width="4"/>`,
  );
}
const SAY = [
  [21.75, 22.85, 'obuolys', 'apple', 'w-obuolys'],
  [22.95, 23.85, 'saulė', 'sun', 'w-saule'],
  [23.95, 24.7, 'ačiū', 'thank you', null],
];
function blue(t) {
  const L = 'ąčęėįšųūž'.split(''),
    C = ['#FFD36B', '#ffffff', '#a9d6fb', '#FFB81C'];
  const letters = Array.from({ length: 15 }, (_, i) => {
    const s = 21.55 + i * 0.21,
      k = (t - s) / 1.7;
    if (k <= 0 || k >= 1) return '';
    const a = -0.62 + rnd(i) * 0.86,
      d = 70 + 820 * out(k);
    const x = 560 + Math.cos(a) * d,
      y = 262 + Math.sin(a) * d * 0.62;
    return `<text x="${x}" y="${y}" font-size="${(60 + rnd(i + 40) * 70) * Math.min(1, k * 5)}" font-weight="800" text-anchor="middle" fill="${C[i % 4]}" opacity="${1 - inn(p(k, 0.75, 1))}" transform="rotate(${(rnd(i + 9) - 0.5) * 40} ${x} ${y})">${L[i % 9]}</text>`;
  }).join('');
  const cur = SAY.find((s) => t >= s[0] - 0.05 && t < s[1] + 0.08);
  const beak = SAY.reduce((m, s) => Math.max(m, talk(t, s[0], s[1] - 0.2)), 0);
  const k = cur ? pop(t, cur[0] - 0.05, 0.3) : 0;
  const up = back(p(t, 21.2, 21.8));
  return `<div style="position:absolute;inset:0;background:#1272c2;color:#fff">${svg(
    [0, 1, 2, 3, 4]
      .map((i) => {
        const r = (t * 150 + i * 190) % 950;
        return `<circle cx="560" cy="262" r="${r + 40}" fill="none" stroke="#2a85d2" stroke-width="40" opacity="${1 - r / 950}"/>`;
      })
      .join('') +
      letters +
      `<g transform="translate(-150 ${100 + (1 - up) * 620}) scale(3.1)">${stork({ hideLegs: true, flap: Math.sin(t * 6) * 6, beak: 0.12 + beak * 0.95, happy: true, neck: Math.sin(t * 3) * 2 })}</g>`,
  )}
${text(690, 410, 86, '#fff', rise(t, 21.5, ['Hear', 'it', 'said.']), H1)}
${cur ? `<div style="position:absolute;left:690px;top:530px;display:flex;align-items:center;gap:22px;background:#fff;color:#26242b;border-radius:28px;padding:14px 32px 14px 22px;box-shadow:0 7px 0 #0c5492;transform-origin:0 50%;transform:scale(${k})">${cur[4] ? `<svg viewBox="0 0 120 120" width="92" height="92">${ART[cur[4]]}</svg>` : `<svg viewBox="-22 0 262 262" width="92" height="92">${stork({ happy: true })}</svg>`}<div><div style="font-size:50px;line-height:1.05;font-weight:800;letter-spacing:-.03em">${cur[2]}</div><div style="font-size:28px;color:#66636d">${cur[3]}</div></div></div>` : ''}</div>`;
}
function green(t) {
  const n = [
    [110, 626, '#7440b0'],
    [282, 578, '#0e7a80'],
    [470, 610, '#b52c6b'],
    [652, 546, '#66660f'],
    [800, 470, '#4550b8'],
    [900, 372, '#80492a'],
    [1002, 290, '#4b4a5c'],
  ];
  const road =
    'M-40 660C60 660 60 626 110 626S210 578 282 578s110 36 188 32 110-60 182-64 90-40 148-76 52-68 100-98 50-60 102-82';
  const len = 1420,
    d = len * (1 - p(t, 24.75, 27.05));
  const hop = t > 27.1 ? Math.abs(Math.sin((t - 27.1) * Math.PI * 2.4)) * -16 : 0;
  return `<div style="position:absolute;inset:0;background:#BFE3FA;color:#26242b">${svg(`<path d="M0 430c200-90 330-50 520-40s380-190 760-200v530H0z" fill="#b5dd9f"/><path d="M0 510c200-60 380-20 560-30s400-190 720-230v470H0z" fill="#8CCB74"/><path d="M0 680c260-20 520 20 760-30s340-110 520-150v220H0z" fill="#4FA356"/>${cloud(700 + t * 4, 60, 1.3)}${cloud(900 + t * 4, 150, 0.8)}${tree(380, 540, 0.9)}${tree(420, 544, 1.15)}${tree(900, 560, 1.1)}${pine(1010, 500, 1, '#4FA356')}${pine(1050, 490, 1.25, '#3f8b46')}${house(560, 632, 1.1)}
<path d="${road}" fill="none" stroke="#d98e00" stroke-width="40" stroke-linecap="round" transform="translate(0 8)" stroke-dasharray="${len}" stroke-dashoffset="${d}"/><path d="${road}" fill="none" stroke="#fff1d1" stroke-width="40" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${d}"/>
<g transform="translate(962 56)">${nest()}<g transform="translate(84 ${76 + hop}) scale(.908)">${stork({ happy: t > 27.1, flap: t > 27.1 ? Math.sin(t * 24) * 24 : null, beak: t > 27.1 ? 0.8 : 0 })}</g></g>
${n
  .map(([x, y, c], i) => {
    const k = pop(t, 25.3 + i * 0.28, 0.35);
    return k > 0
      ? `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cy="9" rx="42" ry="40" fill="#26242b" opacity=".28"/><ellipse rx="42" ry="40" fill="${c}"/><text y="14" text-anchor="middle" font-size="40" font-weight="800" fill="#fff">${i + 1}</text></g>`
      : '';
  })
  .join('')}`)}
${text(72, 64, 86, '#26242b', rise(t, 24.9, ['Seven', 'levels.']), H1)}${text(76, 172, 38, '#26242b', rise(t, 26, ['85', 'topics,', '265', 'short', 'lessons'], 0.07), 'font-weight:500;')}</div>`;
}
function end(t) {
  const c = ['#1272c2', '#cf3728', '#1d7f3d', '#ffffff', '#7440b0'];
  const u = t - 28.55;
  const conf =
    u > 0
      ? Array.from({ length: 90 }, (_, i) => {
          const a = rnd(i) * Math.PI * 2,
            v = 340 + rnd(i + 200) * 640,
            x = 960 + Math.cos(a) * v * (1 - Math.exp(-u * 1.7)) * 0.95,
            y = 330 + Math.sin(a) * v * (1 - Math.exp(-u * 1.7)) * 0.7 + u * u * 46 - 40 * u;
          return `<rect x="-8" y="-5" width="16" height="10" rx="3" fill="${c[i % 5]}" transform="translate(${x} ${y}) rotate(${rnd(i + 77) * 360 + u * 200 * (rnd(i + 5) - 0.5)})"/>`;
        }).join('')
      : '';
  const up = back(p(t, 28.2, 28.85)),
    hop = u > 0 ? Math.abs(Math.sin(u * Math.PI * 1.9)) * -26 * Math.exp(-u * 0.8) : 0,
    cheer = u > 0 && u < 1.7;
  const b = pop(t, 29.95, 0.45);
  return `<div style="position:absolute;inset:0;background:#FFB81C;color:#27242b">${svg(`<circle cx="960" cy="370" r="${310 * up}" fill="#ffc642"/><circle cx="960" cy="370" r="${220 * up}" fill="#ffd36b"/><g transform="translate(655 ${74 + (1 - up) * 640 + hop}) scale(2.45)">${stork({ happy: cheer, flap: cheer ? Math.sin(t * 20) * 24 : null, beak: cheer ? 0.9 : 0, blink: t > 30.9 && t < 31 })}</g>${conf}`)}
${text(80, 176, 128, '#27242b', rise(t, 28.6, ['Gandrius']), 'font-weight:800;letter-spacing:-.045em;')}${text(86, 322, 50, '#27242b', rise(t, 29, ['Learn', 'Lithuanian.'], 0.12), 'font-weight:600;letter-spacing:-.02em;')}
<div style="position:absolute;left:84px;top:430px;transform-origin:0 50%;transform:scale(${b});background:#27242b;color:#fff;border-radius:24px;padding:22px 36px 24px;font-size:36px;font-weight:700;box-shadow:0 8px 0 #000">gandrius.povilaskirna.com</div></div>`;
}
/* Scenes follow each other through a growing circle: [start, draw, x, y]. */
const SCENES = [
  [0, field],
  [6.35, amber, 1010, 300],
  [13.95, purple, 960, 400],
  [21.0, blue, PX + 10 + 342 * PS, PY + 10 + 632 * PS],
  [24.55, green, 300, 262],
  [28.0, end, 1160, 150],
];
const WIPE = 0.62;
function frame(t) {
  let i = 0;
  SCENES.forEach((s, n) => {
    if (t >= s[0]) i = n;
  });
  const s = SCENES[i],
    k = i ? p(t, s[0], s[0] + WIPE) : 1;
  const wiping = k < 1;
  $('dyn').innerHTML = (wiping ? SCENES[i - 1] : s)[1](t);
  const f = phone(t),
    ph = $('phone');
  ph.style.display = f.show ? 'block' : 'none';
  ph.style.transform = `translate(${f.shake}px,${f.y}px)`;
  $('sel').style.opacity = f.sel;
  $('blank').style.display = f.ans ? 'block' : 'none';
  $('ans').style.opacity = f.ans;
  $('panel').style.display = f.ans ? 'block' : 'none';
  $('panel').style.transform = `translateY(${(1 - f.panel) * 202}px)`;
  $('top').innerHTML =
    (t < 21 ? touch(t) : '') +
    (wiping
      ? `<div style="position:absolute;inset:0;clip-path:circle(${io(k) * 1330}px at ${s[2]}px ${s[3]}px)">${s[1](t)}</div>`
      : '');
  if (!wiping && i > 2) ph.style.display = 'none';
}
const $ = (id) => document.getElementById(id);
