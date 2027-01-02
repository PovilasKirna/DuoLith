/* course/*.yaml + rules -> app/course.js. Stops if anything in the course breaks a rule or isn't a Lithuanian word. */
const fs = require('node:fs'),
  path = require('node:path'),
  Y = require('js-yaml'),
  R = require('../rules/lt.js'),
  finishNumber = require('./numbers.js'),
  finishTalk = require('./talks.js');
const root = path.join(__dirname, '..'),
  rd = (p) => Y.load(fs.readFileSync(path.join(root, p), 'utf8'));
const lex = rd('rules/lexicon.yaml'),
  errs = [],
  V = {};
for (const [k, [a, b]] of Object.entries(lex.Verbs)) V[k] = R.verb(k, a, b);
const N = (w) => R.noun(w, lex.Gender[w]);
const cap = (s) => s[0].toUpperCase() + s.slice(1),
  numName = (n) => (n === 'pl' ? ' plural' : '');
const gov = {
  ...R.GOV,
  object: ['acc', 'The thing you do something to is in the accusative'],
  date: ['gen', 'In a date, the month is in the genitive'],
};
const plusNum = (c, n) => R.CASE_NAME[c] + numName(n);
const uniq = (ans, list) => {
  const seen = new Set([ans]),
    o = [];
  for (const [f, n] of list)
    if (f && !seen.has(f)) {
      seen.add(f);
      o.push([f, n]);
    }
  return o.slice(0, 2);
};
const NEAR = {
  nom: ['gen', 'acc', 'ins'],
  gen: ['nom', 'acc', 'ins'],
  acc: ['nom', 'gen', 'ins'],
  ins: ['acc', 'gen', 'nom'],
  loc: ['acc', 'nom', 'gen'],
  dat: ['gen', 'acc', 'nom'],
  voc: ['nom', 'acc', 'gen'],
};
function split(forms) {
  let i = 0;
  const m = Math.min(...forms.map((f) => f.length));
  while (i < m && forms.every((f) => f[i] === forms[0][i])) i++;
  if (i === m) i--;
  return i < 2 ? 0 : i;
} // one letter is no stem: show whole words
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function drill(d) {
  const m = d.Frame.match(/^(.*)\{(\^?)([^:}@]+)(?:@([^:}]+))?:([^}]+)\}(.*)$/);
  if (!m) throw Error('bad frame');
  const [, pre, up, w, with_, form, post] = m,
    [f1, f2] = form.split('.'),
    before = pre.trim().split(/\s+/).pop().toLowerCase().replace(/[,.]/g, '');
  let ans, ansName, wrong, tip;
  if (form === 'inf') {
    const v = V[w];
    if (!v) throw Error(`verb not in lexicon: ${w}`);
    const m = d.Frame.toLowerCase().match(/(norėčiau|norėtum|noriu|nori|norime|moku|reikia|galiu)(?=\s*\{)/);
    if (d.Rule !== 'infinitive' || !m) throw Error('needs a helper verb before the gap');
    ans = v.inf;
    ansName = 'dictionary form';
    wrong = uniq(ans, [
      [v.prs['3'], 'jis form'],
      [v.prs['1sg'], 'aš form'],
    ]);
    tip = () => `After ${m[1]}, the second verb stays in its dictionary form: ${ans}.`;
  } else if (f1 === 'more' || f1 === 'most') {
    const nn = N(with_),
      n = f2 || 'sg',
      c = R.compare(w),
      pick = (x) => R.adj(x)[nn.g][n].nom;
    if (d.Rule !== (f1 === 'more' ? 'than' : 'most')) throw Error('rule should be than or most');
    if (f1 === 'more' && !/ (už|negu) /.test(d.Frame)) throw Error('nothing to compare with');
    if (!d.Frame.toLowerCase().includes(nn[n].nom.toLowerCase()))
      throw Error(`${with_} is not in the sentence`);
    const F = {
      plain: [pick(w), 'plain form'],
      more: [pick(c.more), 'comparing form'],
      most: [pick(c.most), 'most of all'],
    };
    [ans, ansName] = F[f1];
    wrong = uniq(ans, [F.plain, F.more, F.most]);
    const e =
      nn.g === 'm'
        ? n === 'sg'
          ? ['esnis', 'iausias']
          : ['esni', 'iausi']
        : n === 'sg'
          ? ['esnė', 'iausia']
          : ['esnės', 'iausios'];
    tip = () =>
      f1 === 'more'
        ? `To compare two things, use -${e[0]}: ${F.plain[0]} becomes ${ans}.`
        : `For the most of all, use -${e[1]}: ${F.plain[0]} becomes ${ans}.`;
  } else if (R.TENSE[f1]) {
    const v = V[w];
    if (!v) throw Error(`verb not in lexicon: ${w}`);
    ans = v[f1][f2];
    const [pl, pe] = R.PRON[f2];
    if (d.Rule === 'command') {
      if (f1 !== 'imp') throw Error('command needs imp');
      ansName = f2 === '2sg' ? 'command to one friend' : 'command to several people';
      wrong = uniq(ans, [
        [v.inf, 'dictionary form'],
        [v.prs[f2], `${R.PRON[f2][0]} form`],
      ]);
      tip = () =>
        `${
          f2 === '2sg'
            ? 'Telling one friend what to do uses -k'
            : 'Telling several people what to do uses -kite'
        }: ${v.inf} becomes ${ans}.`;
    } else if (d.Rule === 'used') {
      if (f1 !== 'frq') throw Error('used needs frq');
      ansName = 'used to';
      wrong = uniq(ans, [
        [v.prs[f2], 'present'],
        [v.fut[f2], 'future'],
      ]);
      tip = () => `“Used to” has its own form, with -dav-: ${w} becomes ${ans}.`;
    } else if (d.Rule === 'would') {
      if (f1 !== 'cnd') throw Error('would needs cnd');
      ansName = 'would';
      wrong = uniq(ans, [
        [v.prs[f2], 'present'],
        [v.fut[f2], 'future'],
      ]);
      tip = () => `The “would” form of ${w}, with ${pl}, is ${ans}.`;
    } else if (d.Rule === 'person') {
      ansName = `${pl} form`;
      const o = R.PERSONS.filter((p) => p !== f2);
      wrong = uniq(
        ans,
        (f2 === '3'
          ? ['1sg', '2sg']
          : f2 === '1sg'
            ? ['2sg', '3']
            : f2 === '2sg'
              ? ['1sg', '3']
              : ['3', f2 === '1pl' ? '2pl' : '1pl']
        )
          .concat(o)
          .map((p) => [v[f1][p], `${R.PRON[p][0]} form`]),
      );
      tip = () =>
        f2 === '3' ? `jis, ji and jie (he, she and they) all use ${ans}.` : `${pl} (${pe}) goes with ${ans}.`;
      const subj = { '1sg': 'aš', '2sg': 'tu', '1pl': 'mes', '2pl': 'jūs' }[f2];
      if (subj && before !== subj) throw Error(`subject should be ${subj}`);
    } else {
      const wh = R.WHEN[d.Rule];
      if (!wh || wh[0] !== f1) throw Error(`${d.Rule} doesn't fit ${f1}`);
      if (!d.Frame.toLowerCase().includes(d.Rule)) throw Error(`no ${d.Rule} in sentence`);
      ansName = R.TENSE[f1];
      wrong = uniq(
        ans,
        ['prs', 'pst', 'fut'].map((t) => [v[t][f2], R.TENSE[t]]),
      );
      tip = () => `${wh[1]}: ${ans}.`;
    }
  } else {
    const c = f1,
      n = f2 || 'sg';
    if (with_) {
      const nn = N(with_),
        a = R.adj(w);
      if (!nn[n]?.[c]) throw Error('no form');
      const g = nn.g,
        o = g === 'm' ? 'f' : 'm',
        gn = { m: 'masculine', f: 'feminine' },
        noun = nn[n][c];
      if (!post.trim().toLowerCase().startsWith(noun.toLowerCase()))
        throw Error(`expected “${noun}” after the gap`);
      ans = a[g][n][c];
      if (c === 'nom') {
        ansName = gn[g] + numName(n);
        wrong = uniq(ans, [
          [a[o][n][c], gn[o] + numName(n)],
          [a[g][n === 'sg' ? 'pl' : 'sg'][c], gn[g] + (n === 'sg' ? ' plural' : ' singular')],
        ]);
        tip = () => `${noun} is ${gn[g]}${numName(n)}, so ${ans}.`;
      } else {
        ansName = plusNum(c, n);
        wrong = uniq(
          ans,
          NEAR[c].map((x) => [a[g][n][x], plusNum(x, n)]),
        );
        tip = () => `${noun} is in the ${plusNum(c, n)}, so ${a[g].sg.nom} changes with it: ${ans}.`;
      }
    } else {
      const nn = N(w),
        G = gov[d.Rule];
      if (!G) throw Error(`unknown rule ${d.Rule}`);
      if (G[0] !== c) throw Error(`${d.Rule} takes the ${G[0]}, the frame says ${c}`);
      if (!nn[n]) throw Error(`${w} has no ${n}`);
      const prep = /^(į|pas|per|prieš|apie|iš|prie|ant|po|už|tarp|be|su|nėra|yra|iki|nuo|pro|virš)$/.test(
        d.Rule,
      );
      if (prep && before !== d.Rule) throw Error(`“${d.Rule}” should stand just before the gap`);
      if (lex.Verbs[d.Rule.replace(/^ne/, '')] || lex.Verbs[d.Rule]) {
        const neg = !lex.Verbs[d.Rule],
          v = V[neg ? d.Rule.slice(2) : d.Rule],
          all = new Set(
            ['prs', 'pst', 'fut', 'cnd', 'imp']
              .flatMap((t) => Object.values(v[t]))
              .concat(v.inf)
              .filter(Boolean)
              .map((x) => (neg ? 'ne' : '') + x),
          );
        if (
          !d.Frame.toLowerCase()
            .split(/[^\p{L}]+/u)
            .some((x) => all.has(x))
        )
          throw Error(`no form of ${d.Rule} in the sentence`);
      }
      if ((d.Rule === 'many' && n !== 'pl') || (d.Rule === 'lots' && n !== 'pl'))
        throw Error('needs a plural');
      ans = nn[n][c];
      ansName = plusNum(c, n);
      wrong = uniq(
        ans,
        d.Rule === 'many'
          ? [
              [nn.sg.nom, 'singular'],
              [nn.pl.acc, 'accusative plural'],
              [nn.pl.gen, 'genitive plural'],
            ]
          : NEAR[c].filter((x) => !(d.Avoid || []).includes(x)).map((x) => [nn[n][x], plusNum(x, n)]),
      );
      if (d.Rule === 'many') ansName = 'plural';
      const base = n === 'pl' && d.Rule !== 'many' ? nn.pl.nom : nn.sg.nom,
        ch =
          /[td](is|ys|ė|ias)$/.test(w) && /(č|dž)/.test(ans.slice(split([base, ans])))
            ? `, and ${/t(is|ys|ė)$/.test(w) ? 't turns into č' : 'd turns into dž'}`
            : '';
      tip = () => `${G[1]}: ${ans === base ? `${ans} doesn’t change` : `${base} becomes ${ans}`}${ch}.`;
    }
  }
  if (!ans || wrong.length < 2) throw Error('not enough different forms');
  const t = tip();
  if (up) {
    ans = cap(ans);
    wrong = wrong.map(([a, b]) => [cap(a), b]);
  }
  const forms = [ans, ...wrong.map((x) => x[0])],
    i = split(forms),
    o = [[ans, ansName], ...wrong];
  const r = hash(d.Id) % 3;
  [o[0], o[r]] = [o[r], o[0]];
  return {
    lt: `${pre}${ans.slice(0, i)}[${ans.slice(i)}]${post}`,
    opts: o.map(([f, n]) => `${f.slice(i)} = ${n}`).join(', '),
    tip: cap(t) === t || /^[a-ząčęėįšųūž]+ \(/.test(t) || /^[a-ząčęėįšųūž]/.test(t) ? t : cap(t),
  };
}
/** A verb in one time for each person, and two of its forms that don't belong there. The API does the same. */
function table({ Word, Form }) {
  const v = V[Word];
  if (!v) throw Error(`verb not in lexicon: ${Word}`);
  if (!R.TENSE[Form]) throw Error(`unknown form ${Form}`);
  if (Form === 'imp') throw Error('a table needs a form for each person, and nobody commands themselves');
  const forms = R.PERSONS.map((person) => v[Form][person]),
    others = [v.imp['2sg'], v[Form === 'pst' ? 'prs' : 'pst']['3']];
  return { form: Form, forms, x: others.filter((other) => !forms.includes(other)) };
}
/** Who does something to whom, the wrong answer too. The API does the same, and checks the words. */
function pair({ Phrase, Translation, Who, Whom }) {
  const done = /^[^[\]]*\[(\p{L}+)\][^[\]]*$/u.exec(Phrase)?.[1];
  const [, who, verb, whom, end] = /^([^[\]]+) \[([^[\]]+)\] ([^[\]]+?)([.!]?)$/.exec(Translation) || [];
  if (!done || !verb) throw Error('a pair needs square brackets around whom, and around the English verb');
  return {
    lt: Phrase.replace(/[[\]]/g, ''),
    en: Translation.replace(/[[\]]/g, ''),
    swapped: `${cap(whom)} ${verb} ${who[0].toLowerCase()}${who.slice(1)}${end}`,
    question: `Who ${verb} whom?`,
    tip: `The accusative, ${done.toLowerCase()}, says whom. The order of the words doesn’t change that.`,
    who: Who,
    whom: Whom,
  };
}
const ITEMS = [],
  BOOKS = [],
  ids = new Set(),
  src = rd('course/sources.yaml');
// Lines that wait in the admin panel. Learners don't get them, so nothing here does.
const waiting = new Set();
let generated = 0;
const course = rd('course/course.yaml');
for (const mod of course.Modules) {
  const M = rd(`course/${mod}/module.yaml`),
    b = { c: M.Module.Colour, d: M.Module.Shade, en: M.Module.Translation, cover: M.Module.Cover, t: [] };
  BOOKS.push(b);
  for (const f of M.Skills) {
    const s = rd(`course/${mod}/skills/${f}`),
      S = s.Skill,
      t = { id: S.Id, name: S.Name, en: S.Translation, gr: S.Grammar };
    b.t.push(t);
    if (
      S.Source !== 'intro' &&
      !src[S.Source.replace(/\.\d+$/, '').replace(/\d$/, '')] &&
      !src[S.Source.replace(/\.\d+$/, '')]
    )
      errs.push(`${S.Id}: unknown source ${S.Source}`);
    for (const kind of ['New words', 'Phrases', 'Drills', 'Tables', 'Pairs', 'Numbers', 'Talks'])
      s[kind] = (s[kind] || []).filter((line) => !line['Not ready'] || !waiting.add(line.Id));
    const push = (o) => {
      if (ids.has(o.id)) errs.push(`duplicate id ${o.id}`);
      ids.add(o.id);
      ITEMS.push(o);
    };
    for (const w of s['New words'])
      push({ id: w.Id, k: 'w', lt: w.Word, en: w.Translation, ...(w.Syllables && { sy: w.Syllables }) });
    for (const p of s.Phrases)
      push({
        id: p.Id,
        k: 'p',
        lt: p.Phrase,
        en: p.Translation,
        alt: (p['Alternative versions'] || []).join('; '),
        ...(p.Decoys ? { x: p.Decoys } : {}),
      });
    for (const d of s.Drills)
      try {
        const said = d.Syllables && { sy: d.Syllables };
        if (d.Frame) {
          generated++;
          push({ id: d.Id, k: 'd', en: d.Translation, ...drill(d), ...said });
        } else
          push({
            id: d.Id,
            k: 'd',
            lt: d.Phrase,
            en: d.Translation,
            opts: d.Options.join(', '),
            tip: d.Tip,
            ...said,
          });
      } catch (e) {
        errs.push(`${S.Id}/${d.Id}: ${e.message}`);
      }
    for (const d of s.Tables)
      try {
        push({ id: d.Id, k: 't', lt: d.Word, en: d.Translation, ...table(d) });
      } catch (e) {
        errs.push(`${S.Id}/${d.Id}: ${e.message}`);
      }
    for (const d of s.Pairs)
      try {
        push({ id: d.Id, k: 'r', ...pair(d) });
      } catch (e) {
        errs.push(`${S.Id}/${d.Id}: ${e.message}`);
      }
    for (const { Id, Phrase, Translation, Shows } of s.Numbers)
      try {
        const shows = String(Shows);
        push({ id: Id, k: 'n', lt: Phrase, en: Translation, shows, ...finishNumber(Phrase, shows) });
      } catch (e) {
        errs.push(`${S.Id}/${Id}: ${e.message}`);
      }
    for (const d of s.Talks)
      try {
        push({ id: d.Id, k: 's', ...finishTalk(d) });
      } catch (e) {
        errs.push(`${S.Id}/${d.Id}: ${e.message}`);
      }
    if (s.Lessons) t.ls = s.Lessons;
    if (s.Practice) t.pr = s.Practice;
  }
}
// A lesson can have a line of a later topic, so this comes when every topic has been read.
const ready = (lists) => lists.map((ids) => ids.filter((id) => !waiting.has(id)));
for (const b of BOOKS)
  for (const t of b.t) {
    if (t.ls) t.ls = ready(t.ls);
    if (t.pr) t.pr = ready(t.pr);
    if (!t.pr?.flat().length) delete t.pr;
    for (const i of (t.ls || []).flat()) if (!ids.has(i)) errs.push(`${t.id}: lesson uses unknown line ${i}`);
    for (const i of (t.pr || []).flat())
      if (!ids.has(i)) errs.push(`${t.id}: Practice uses unknown line ${i}`);
    // The API checks the rest: CourseDraft.cs that the lists are right, CourseChecker.cs that every word was taught.
    if (t.pr?.length && t.pr.length !== t.ls?.length)
      errs.push(`${t.id}: needs a list of Practice for each lesson`);
  }
// every drill has its answer among its options, and every Lithuanian word is in the dictionary
const isWord = require('./words.js')(root),
  unknown = {};
for (const o of ITEMS) {
  if (o.k === 'd') {
    const e = o.lt.match(/\[(.+?)\]/)[1],
      op = o.opts.split(', ').map((x) => x.split(' = ')[0].trim());
    if (!op.includes(e)) errs.push(`${o.id}: answer missing from options`);
    if (new Set(op).size < op.length) errs.push(`${o.id}: repeated option`);
  }
  const replies = (o.questions || []).filter(({ replyTo }) => replyTo).flatMap(({ wrong }) => wrong);
  for (const w of [o.lt.replace(/[[\]]/g, ''), o.alt || '', ...(o.forms || []), ...replies]
    .join(' ')
    .split(/[^\p{L}]+/u)
    .filter(Boolean))
    if (!isWord(w)) {
      unknown[w] ??= [];
      unknown[w].push(o.id);
    }
}
const allow = new Set(lex['Checked by hand'] || []);
for (const w in unknown)
  if (!allow.has(w)) errs.push(`not in the dictionary: ${w} (${unknown[w].join(', ')})`);
if (errs.length) {
  console.error(`${errs.join('\n')}\n\n${errs.length} problems. Nothing was built.`);
  process.exit(1);
}
fs.writeFileSync(
  path.join(root, 'app/course.js'),
  '// Built from course/ by tools/build.js. Edit the YAML, not this file.\nconst ITEMS=' +
    JSON.stringify(ITEMS).replace(/\},\{/g, '},\n{') +
    ';\nconst BOOKS=' +
    JSON.stringify(BOOKS).replace(/\},\{"id"/g, '},\n{"id"') +
    ';\n',
);
console.log(
  `${ITEMS.length} lines (${generated} drills worked out by the rules), ${BOOKS.flatMap((b) => b.t).length} topics, ${BOOKS.flatMap((b) => b.t).filter((t) => t.ls).length} written, ${BOOKS.flatMap((b) => b.t).reduce((n, t) => n + (t.ls ? t.ls.length : 0), 0)} New steps, ${BOOKS.flatMap((b) => b.t).reduce((n, t) => n + (t.pr || []).flat().length, 0)} Practice sentences, and ${waiting.size} lines wait`,
);
