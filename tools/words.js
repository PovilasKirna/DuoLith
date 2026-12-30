/* Is this a Lithuanian word? Looks it up through the hunspell affix rules without expanding the whole dictionary. */
const fs = require('fs'),
  path = require('path');
module.exports = (root) => {
  const D = path.join(root, 'node_modules/dictionary-lt/index.'),
    dic = new Map(),
    S = new Map(),
    P = [];
  for (const l of fs
    .readFileSync(D + 'dic', 'utf8')
    .split('\n')
    .slice(1)) {
    const [w, f = ''] = l.trim().split('/');
    if (w) dic.set(w, (dic.get(w) || '') + f);
  }
  for (const l of fs.readFileSync(D + 'aff', 'utf8').split('\n')) {
    const a = l.trim().split(/\s+/);
    if (a.length < 5 || !/^[SP]FX$/.test(a[0])) continue;
    const add = a[3].split('/')[0],
      r = {
        f: a[1],
        strip: a[2] === '0' ? '' : a[2],
        add: add === '0' ? '' : add,
        c: new RegExp(a[0] === 'SFX' ? (a[4] === '.' ? '' : a[4]) + '$' : '^' + (a[4] === '.' ? '' : a[4])),
      };
    if (a[0] === 'PFX') P.push(r);
    else {
      if (!S.has(r.add)) S.set(r.add, []);
      S.get(r.add).push(r);
    }
  }
  const stem = (w, need) => {
    if (dic.has(w) && (!need || dic.get(w).includes(need))) return true;
    for (let i = 0; i <= w.length; i++)
      for (const r of S.get(w.slice(i)) || []) {
        const s = w.slice(0, i) + r.strip;
        if (dic.has(s) && r.c.test(s)) {
          const f = dic.get(s);
          if (f.includes(r.f) && (!need || f.includes(need))) return true;
        }
      }
    return false;
  };
  const one = (w) => stem(w) || P.some((p) => w.startsWith(p.add) && stem(w.slice(p.add.length), p.f));
  return (w) => one(w) || one(w.toLowerCase()) || one(w[0].toUpperCase() + w.slice(1));
};
