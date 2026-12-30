// one-off: adds lines to topic files that have none yet; leaves written topics alone
const fs = require('node:fs'),
  path = require('node:path'),
  R = `${path.resolve(__dirname, '..')}/`,
  Y = require(`${R}node_modules/js-yaml`);
const [, , src] = process.argv;
const files = {};
for (const k of [1, 2, 3, 4, 5, 6, 7]) {
  const d = `${R}course/level-${k}/skills/`;
  for (const f of fs.readdirSync(d)) {
    const y = Y.load(fs.readFileSync(d + f, 'utf8'));
    files[y.Skill.Id] = { p: d + f, k, y };
  }
}
const seen = new Set();
for (const f of Object.values(files))
  for (const s of ['New words', 'Phrases', 'Drills']) for (const x of f.y[s] || []) seen.add(x.Id);
const slug = (s) =>
  s
    .replace(/\{\^?([^:}@]+)[^}]*\}/g, '$1')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 4)
    .join('-');
let n = 0,
  bad = 0;
for (const block of fs.readFileSync(src, 'utf8').split(/^@/m).slice(1)) {
  const [id, ...ls] = block.trim().split('\n'),
    f = files[id];
  if (!f) {
    console.log('no topic', id);
    bad++;
    continue;
  }
  if (f.y.Lessons) {
    console.log('already written, skipped:', id);
    continue;
  }
  const W = [],
    P = [],
    D = [],
    L = [[]];
  const mk = (k, s) => {
    let b = `${f.k}${k}-${slug(s)}`,
      i = b,
      c = 2;
    while (seen.has(i)) i = `${b}-${c++}`;
    seen.add(i);
    L.at(-1).push(i);
    n++;
    return i;
  };
  for (const l of ls) {
    if (l === '--') {
      L.push([]);
      continue;
    }
    const k = l[0],
      r = l.slice(2);
    if (k === '+') {
      L.at(-1).push(r.trim());
      continue;
    }
    const e = r.indexOf(' = ');
    if (e < 0) {
      console.log('bad line', l);
      bad++;
      continue;
    }
    const lt = r.slice(0, e),
      [en, a, b] = r.slice(e + 3).split(' | ');
    if (k === 'w') W.push({ Id: mk('w', lt), Word: lt, Translation: en });
    else if (k === 'p')
      P.push({
        Id: mk('p', lt),
        Phrase: lt,
        Translation: en,
        ...(a ? { 'Alternative versions': a.split('; ') } : {}),
      });
    else if (k === 'x')
      D.push({
        Id: mk('d', lt.replace(/[[\]]/g, '')),
        Phrase: lt,
        Translation: en,
        Options: a.split(', '),
        Tip: b,
      });
    else if (k === 'd') {
      const [t, rule] = en.split(' # '),
        m = rule.trim().match(/^(.*?)(?: -(\w+))?$/);
      D.push({ Id: mk('d', lt), Frame: lt, Translation: t, Rule: m[1], ...(m[2] ? { Avoid: [m[2]] } : {}) });
    } else {
      console.log('bad line', l);
      bad++;
    }
  }
  const o = { Skill: f.y.Skill };
  if (W.length) o['New words'] = W;
  if (P.length) o.Phrases = P;
  if (D.length) o.Drills = D;
  o.Lessons = L;
  fs.writeFileSync(f.p, Y.dump(o, { lineWidth: -1 }));
}
console.log(n, 'lines added,', bad, 'problems');
