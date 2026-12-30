// voice/*/index.json -> course/recordings.yaml: which recording each text has. The files themselves are in the store, named
// after their SHA-256. Only adds texts that aren't in the list yet, because the others can have a newer one by now.
// node tools/recordings.js
const fs = require('node:fs'),
  crypto = require('node:crypto'),
  Y = require('js-yaml');
const LIST = 'course/recordings.yaml',
  HEAD = `# Which recording each text has. The app plays it from /recordings/<hash>.mp3.
# A new text is added by \`node tools/recordings.js\`. A deployment never changes a text that has a recording already.
`;
const words = (s) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const list = (fs.existsSync(LIST) && Y.load(fs.readFileSync(LIST, 'utf8'))) || {},
  before = Object.keys(list).length;
for (const voice of ['alice', 'george', 'jessica', 'will'])
  for (const { n, text, list: isFromList, pair } of Object.values(
    JSON.parse(fs.readFileSync(`voice/${voice}/index.json`)),
  )) {
    const file = fs.readFileSync(`voice/${voice}/${String(n).padStart(4, '0')}.mp3`);
    list[words(text)] ??= {
      hash: crypto.createHash('sha256').update(file).digest('hex'),
      voice,
      way: pair ? 'words-before' : isFromList ? 'list' : 'alone',
      number: n,
    };
  }
const sorted = Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b, 'lt')));
fs.writeFileSync(LIST, HEAD + Y.dump(sorted, { flowLevel: 1, lineWidth: -1 }));
console.log(before, 'texts had a recording,', Object.keys(sorted).length, 'have one now');
