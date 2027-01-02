/* app/course.js and art.js -> web/src/content/*.json, for the React app. Run by `npm run content`. */
const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path'),
  yaml = require('js-yaml'),
  { CASES, noun } = require('../rules/lt.js'),
  stepsOf = require('./steps.js'),
  syllablesOf = require('./syllables.js');
const root = path.join(__dirname, '..'),
  out = path.join(root, 'web/src/content');
const read = (f) => fs.readFileSync(path.join(root, 'app', f), 'utf8');
const c = {};
vm.createContext(c);
vm.runInContext(`${read('course.js')}\n${read('art.js')}\n;globalThis.r={ITEMS,BOOKS,ART}`, c);
const { ITEMS, BOOKS, ART } = c.r;

const TIMES = { prs: 'present', pst: 'past', fut: 'future', frq: 'habit', cnd: 'would' };

const items = ITEMS.map((i) => {
  const base = { id: i.id, lt: i.lt, en: i.en };
  const syllables = i.sy ? syllablesOf(i.sy) : null;
  if (i.k === 'w') return { kind: 'word', ...base, syllables };
  if (i.k === 'p')
    return {
      kind: 'phrase',
      ...base,
      alternatives: (i.alt || '')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean),
      decoys: i.x || [],
    };
  if (i.k === 't') return { kind: 'table', ...base, form: TIMES[i.form], forms: i.forms, decoys: i.x };
  if (i.k === 'r') {
    const { swapped, question, who, whom, tip } = i;
    const bare = [who, whom].find((id) => !ART[id]);
    if (bare) throw Error(`${i.id}: ${bare} has no picture`);
    return { kind: 'pair', ...base, swapped, question, who, whom, tip, form: 'accusative' };
  }
  if (i.k === 'n') {
    const { shows, decoys, question, tip } = i;
    return { kind: 'number', ...base, shows, decoys, question, tip };
  }
  if (i.k === 's') return { kind: 'talk', ...base, people: i.people, turns: i.turns, questions: i.questions };
  // A form's name can hold a comma ("jis, ji and jie form"), so named options are cut only before the next name.
  const options = i.opts
    .split(i.opts.includes('=') ? /,(?=[^,]*=)/ : ',')
    .map((s) => s.split('=').map((x) => x.trim()))
    .filter((a) => a[0])
    .map(([text, name]) => ({ text, name: name || null }));
  return { kind: 'drill', ...base, options, tip: i.tip, syllables };
});
const drills = new Set(
  items.filter(({ kind }) => ['drill', 'table', 'pair', 'number'].includes(kind)).map(({ id }) => id),
);
const talks = new Set(items.filter(({ kind }) => kind === 'talk').map(({ id }) => id));
const written = BOOKS.flatMap((b, n) => b.t.filter((t) => t.ls).map((t) => ({ ...t, level: n + 1 })));
const steps = stepsOf(
  written.map(({ id, level, ls, pr }) => ({ id, level, lessons: ls, practice: pr })),
  (id) => drills.has(id),
  (id) => talks.has(id),
);
const levels = BOOKS.map((b, n) => ({
  number: n + 1,
  name: b.en,
  topics: written.flatMap(({ id, name, en, gr, level }, i) =>
    level === n + 1 ? [{ id, name, translation: en, grammar: gr, lessons: steps[i] }] : [],
  ),
}));

fs.mkdirSync(out, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(out, name), `${JSON.stringify(data)}\n`);
write('course.json', { items, levels });
write('art.json', ART);

// The pages that are finished before anyone opens them need little of all that, so that they load quickly.
const recordings = yaml.load(fs.readFileSync(path.join(root, 'course/recordings.yaml'), 'utf8'));
const textOf = (lt) => lt.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '');
const ofKind = (kind) => items.filter((item) => item.kind === kind).length;
const shownOn = {
  'the front page': ['d-cukraus', 'd-pienu', 'g-labas'],
  'the guide to the cases': [
    '5p-geras-draugas-visada-padeda',
    '5d-negeriu-kava',
    '6d-rasau-laiska-draugas',
    '2d-piesiu-nama',
    'd-pienu',
    '2d-mama-virtuveje',
    '2d-drauge',
  ],
  'the guide to numbers': ['7d-klaseje-yra-dvidesimt-vienas', '2d-trys-eurai', '2d-desimt-euru'],
  'the guide to the alphabet':
    '2w-sasiuvinis w-cekis s-sese w-kate 1p-i-mokykla w-suo n-kiek 2w-jura w-zuvis 4w-cepelinai 3w-jaunas w-raudona w-ezys w-kaina w-saule 1p-kur-eini 5w-sachmatai 3p-nesuprantu-sio-zodzio'.split(
      ' ',
    ),
  'the guide to greetings':
    'g-labas p-labadiena 2d-drauge g-kaip g-gerai g-vardas g-mano 5p-malonu-susipazinti p-geros p-pakartokite 2p-kur-parkas g-viso'.split(
      ' ',
    ),
  'the guide to stress':
    'w-saule 1w-piestukas 1w-mokykla w-brolis 1w-ranka 1w-galva w-kate 1w-draugas q-kate 1w-vakaras 1d-trys-dovanos 7d-ieskau-dovana-draugei 7w-vaisius 4d-vaikai-valgyti-vaisius'.split(
      ' ',
    ),
};
const lineOf = new Map(items.map((item) => [item.id, item]));
for (const [page, ids] of Object.entries(shownOn))
  for (const id of ids)
    if (!lineOf.has(id)) throw new Error(`There is no ${id} in the course any more, but ${page} shows it`);
const shown = [...new Set(Object.values(shownOn).flat())].map((id) => lineOf.get(id));

const caseNames = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'vocative'];
const named = (forms) => Object.fromEntries(CASES.map((of, i) => [caseNames[i], forms[of]]));
const tables = ['1w-draugas', 'c-kava', 'w-namas'].map((id) => {
  const { lt } = lineOf.get(id) ?? {};
  if (!lt)
    throw new Error(`There is no ${id} in the course any more, but the guide to the cases shows its forms`);
  const { g, sg, pl } = noun(lt);
  return { id, forms: { gender: g === 'f' ? 'feminine' : 'masculine', one: named(sg), many: named(pl) } };
});
write('site.json', {
  topics: levels.flatMap(({ topics }) => topics).length,
  words: ofKind('word'),
  phrases: ofKind('phrase'),
  // Only those in a lesson: a line can be recorded before a lesson has it.
  voices: new Set(
    steps
      .flat()
      .flatMap(({ itemIds }) => itemIds)
      .flatMap((id) => recordings[textOf(lineOf.get(id).lt)]?.voice ?? []),
  ).size,
  levels: levels.map(({ number, name }) => ({ number, name })),
  lines: [...new Set([...shown, ...tables.map(({ id }) => lineOf.get(id))])],
  tables,
  // By what they say, as the API gives them.
  recordings: shown.flatMap(({ lt }) => {
    const text = textOf(lt);
    return recordings[text] ? [{ text, hash: recordings[text].hash }] : [];
  }),
});
// For pages that were opened before the recordings moved to the store. The release after the next can leave them out.
const pub = path.join(root, 'web/public/voice');
fs.rmSync(pub, { recursive: true, force: true });
fs.cpSync(path.join(root, 'app/voice'), pub, { recursive: true });
