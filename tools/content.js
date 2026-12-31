/* app/course.js and art.js -> web/src/content/*.json, for the React app. Run by `npm run content`. */
const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path'),
  yaml = require('js-yaml'),
  stepsOf = require('./steps.js');
const root = path.join(__dirname, '..'),
  out = path.join(root, 'web/src/content');
const read = (f) => fs.readFileSync(path.join(root, 'app', f), 'utf8');
const c = {};
vm.createContext(c);
vm.runInContext(`${read('course.js')}\n${read('art.js')}\n;globalThis.r={ITEMS,BOOKS,ART}`, c);
const { ITEMS, BOOKS, ART } = c.r;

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

fs.mkdirSync(out, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(out, name), `${JSON.stringify(data)}\n`);
write('course.json', { items, levels });
write('art.json', ART);

// The pages that are finished before anyone opens them need little of all that, so that they load quickly.
const recordings = yaml.load(fs.readFileSync(path.join(root, 'course/recordings.yaml'), 'utf8'));
const ofKind = (kind) => items.filter((item) => item.kind === kind).length;
const shown = ['d-cukraus', 'd-pienu', 'g-labas'].map((id) => {
  const line = items.find((item) => item.id === id);
  if (!line) throw new Error(`The front page shows ${id}, which isn't in the course`);
  return line;
});
write('site.json', {
  topics: levels.flatMap(({ topics }) => topics).length,
  words: ofKind('word'),
  phrases: ofKind('phrase'),
  voices: new Set(Object.values(recordings).map(({ voice }) => voice)).size,
  levels: levels.map(({ number, name }) => ({ number, name })),
  lines: shown,
  // By what they say, as the API gives them.
  recordings: shown.flatMap(({ lt }) => {
    const text = lt.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '');
    return recordings[text] ? [{ text, hash: recordings[text].hash }] : [];
  }),
});
// For pages that were opened before the recordings moved to the store. The release after the next can leave them out.
const pub = path.join(root, 'web/public/voice');
fs.rmSync(pub, { recursive: true, force: true });
fs.cpSync(path.join(root, 'app/voice'), pub, { recursive: true });
