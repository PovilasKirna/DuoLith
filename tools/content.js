/* app/course.js, voice.js and art.js -> web/src/content/*.json, for the React app. Run by `npm run content`. */
const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path');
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
/** The same lessons as the API makes, ending with the review. */
const lessonsIn = (topic, level) => [
  ...topic.ls.map((itemIds, i) => ({
    id: `${topic.id}-${i + 1}`,
    name: `Lesson ${i + 1}`,
    kind: 'new',
    itemIds,
    topicId: topic.id,
    level,
  })),
  {
    id: `${topic.id}-r`,
    name: 'Review',
    kind: 'review',
    itemIds: [...new Set(topic.ls.flat())],
    topicId: topic.id,
    level,
  },
];
const levels = BOOKS.map((b, n) => ({
  number: n + 1,
  name: b.en,
  topics: b.t
    .filter((t) => t.ls)
    .map((t) => ({ id: t.id, name: t.name, translation: t.en, grammar: t.gr, lessons: lessonsIn(t, n + 1) })),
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
