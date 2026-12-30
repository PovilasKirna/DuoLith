/* Compares the rules with every noun, adjective and verb in UniMorph Lithuanian. Usage: node test/unimorph.js path/to/lit */
const fs = require('node:fs'),
  R = require('../rules/lt.js');
const bare = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0303]/g, '')
    .replace(/([ijIJ]\u0328?)\u0307/g, '$1')
    .normalize('NFC');
const C = { NOM: 'nom', GEN: 'gen', DAT: 'dat', ACC: 'acc', INST: 'ins', LOC: 'loc', VOC: 'voc' };
const L = {};
for (const l of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  const [a, b, t] = l.split('\t');
  if (!t || /\s/.test(a)) continue;
  const p = t.trim().split(';')[0],
    k = `${p}|${bare(a)}`;
  L[k] ??= {};
  L[k][t.trim()] ??= new Set();
  L[k][t.trim()].add(bare(b));
}
const st = {},
  bad = [];
const cmp = (kind, w, t, set, mine) => {
  st[kind] ??= { n: 0, ok: 0 };
  const s = st[kind];
  s.n++;
  if (set.has(mine)) s.ok++;
  else bad.push([kind, w, t, [...set].join('/'), mine]);
};
for (const k in L) {
  const [p, w] = k.split('|'),
    F = L[k];
  try {
    if (p === 'N') {
      const g = [...(F['N;GEN;SG'] || [])].some((x) => x.endsWith('ies')) ? 'f' : undefined,
        n = R.noun(w, g);
      for (const t in F) {
        const [, c, num] = t.split(';');
        cmp('noun', w, t, F[t], n[num.toLowerCase()]?.[C[c]]);
      }
    }
    if (p === 'ADJ') {
      const a = R.adj(w);
      for (const t in F) {
        const [, c, num, g, d] = t.split(';');
        if (!C[c] || d !== 'POS') continue;
        cmp('adjective', w, t, F[t], a[g === 'MASC' ? 'm' : 'f'][num.toLowerCase()][C[c]]);
      }
    }
    if (p === 'V') {
      const one = (t) => [...F[t]][0],
        v = R.verb(w, one('V;3;SG;PRS;IND'), one('V;3;SG;PST;IND'));
      for (const t in F) {
        if (/PTCP/.test(t)) continue;
        const [, pe, num, ...r] = t.split(';');
        const x = r.join(';'),
          te = {
            'PRS;IND': 'prs',
            'PST;IND': 'pst',
            'PST;FREQ;IND': 'frq',
            'FUT;IND': 'fut',
            IMP: 'imp',
            SBJV: 'cnd',
          }[x];
        if (!te || (te === 'imp' && pe === '3')) continue;
        cmp('verb', w, t, F[t], v[te][pe === '3' ? '3' : pe + num.toLowerCase()]);
      }
    }
  } catch (e) {
    bad.push([p, w, 'error', '', e.message]);
  }
}
for (const k in st)
  console.log(k.padEnd(10), `${st[k].ok}/${st[k].n}`, `${((100 * st[k].ok) / st[k].n).toFixed(2)}%`);
const by = {};
for (const [kind, word, ...rest] of bad) {
  by[`${kind} ${word}`] ??= [];
  by[`${kind} ${word}`].push(rest.join(' '));
}
const ks = Object.keys(by);
console.log(ks.length, 'words with a difference');
if (process.argv[3])
  for (const k of ks.slice(0, +process.argv[3]))
    console.log(k, '|', by[k].slice(0, 3).join(' | '), by[k].length);
