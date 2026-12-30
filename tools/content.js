/* app/course.js, voice.js and art.js -> web/src/content/*.json, for the React app. Run by `npm run content`. */
const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path'),
  stepsOf = require('./steps.js');
const root = path.join(__dirname, '..'),
  out = path.join(root, 'web/src/content');
const read = (f) => fs.readFileSync(path.join(root, 'app', f), 'utf8');
const c = {};
vm.createContext(c);
vm.runInContext(
  `${read('course.js')}\n${read('voice.js')}\n${read('art.js')}\n;globalThis.r={ITEMS,BOOKS,SPOKEN,ART}`,
  c,
);
const { ITEMS, BOOKS, SPOKEN, ART } = c.r;

const items = ITEMS.map((i) => {
  const base = { id: i.id, lt: i.lt, en: i.en };
  if (i.k === 'w') return { kind: 'word', ...base };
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
  // A form's name can hold a comma ("jis, ji and jie form"), so named options are cut only before the next name.
  const options = i.opts
    .split(i.opts.includes('=') ? /,(?=[^,]*=)/ : ',')
    .map((s) => s.split('=').map((x) => x.trim()))
    .filter((a) => a[0])
    .map(([text, name]) => ({ text, name: name || null }));
  return { kind: 'drill', ...base, options, tip: i.tip };
});
const drills = new Set(items.filter(({ kind }) => kind === 'drill').map(({ id }) => id));
const written = BOOKS.flatMap((b, n) => b.t.filter((t) => t.ls).map((t) => ({ ...t, level: n + 1 })));
const steps = stepsOf(
  written.map(({ id, level, ls, pr }) => ({ id, level, lessons: ls, practice: pr })),
  (id) => drills.has(id),
);
const levels = BOOKS.map((b, n) => ({
  number: n + 1,
  name: b.en,
  topics: written.flatMap(({ id, name, en, gr, level }, i) =>
    level === n + 1 ? [{ id, name, translation: en, grammar: gr, lessons: steps[i] }] : [],
  ),
}));
const voice = Object.fromEntries(
  Object.entries(SPOKEN).map(([k, [file, start, length, speaker, says, meaning]]) => [
    k,
    { file, start, length, speaker, ...(says ? { says, meaning } : {}) },
  ]),
);

fs.mkdirSync(out, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(out, name), `${JSON.stringify(data)}\n`);
write('course.json', { items, levels });
write('voice.json', voice);
write('art.json', ART);
const pub = path.join(root, 'web/public/voice');
fs.rmSync(pub, { recursive: true, force: true });
fs.cpSync(path.join(root, 'app/voice'), pub, { recursive: true });
