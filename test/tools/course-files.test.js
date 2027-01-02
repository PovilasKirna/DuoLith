// node --test test/tools
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  files = require('../../tools/course-files.js');

const LETTERS = `Skill:
  Id: raides
  Name: Raidės
  Translation: Letters
  Grammar: 'Letters: š, ė'
  Source: intro
Drills:
  - Id: l-suo
    Phrase: '[š]uo'
    Translation: dog
    Options:
      - š
      - s = plain
    Tip: š sounds like sh in “ship”.
  - Id: d-suo
    Frame: Mano {šuo:acc}.
    Translation: My dog.
    Rule: object
    Avoid:
      - gen
New words:
  - Id: w-suo
    Word: šuo
    Translation: dog
Phrases:
  - Id: p-suo
    Phrase: Čia šuo.
    Translation: Here is a dog.
    Alternative versions:
      - Šuo čia.
Lessons:
  - - w-suo
    - l-suo
  - - d-suo
    - p-suo
`;
const MODULE = `Module:
  Name: Level 1
  Translation: First words
  Colour: '#e0457f'
Skills:
  - pirma.yaml
`;
const LEXICON = `# Verbs need three forms.
Verbs:
  būti: [yra, buvo]
Gender:
  dėdė: m
Adjectives: [raudonas]
Checked by hand:
  - katytė   # not in the dictionary
`;
const SOURCE = {
  levels: [{ number: 1, name: 'First words' }],
  topics: [
    {
      id: 'raides',
      level: 1,
      description: { name: 'Raidės', translation: 'Letters', grammar: 'Letters: š, ė', source: 'intro' },
      lessons: [
        ['w-suo', 'l-suo'],
        ['d-suo', 'p-suo'],
      ],
      practice: [],
    },
  ],
  lines: [
    { id: 'w-suo', content: { kind: 'word', text: 'šuo', translation: 'dog' } },
    {
      id: 'p-suo',
      content: {
        kind: 'phrase',
        text: 'Čia šuo.',
        translation: 'Here is a dog.',
        alternatives: ['Šuo čia.'],
        decoys: [],
      },
    },
    {
      id: 'l-suo',
      content: {
        kind: 'drill',
        text: '[š]uo',
        translation: 'dog',
        options: [
          { text: 'š', name: null },
          { text: 's', name: 'plain' },
        ],
        tip: 'š sounds like sh in “ship”.',
      },
    },
    {
      id: 'd-suo',
      content: {
        kind: 'frame',
        frame: 'Mano {šuo:acc}.',
        translation: 'My dog.',
        rule: 'object',
        avoid: ['gen'],
      },
    },
  ].map((line) => ({ topicId: 'raides', ...line })),
  lexicon: {
    verbs: [{ infinitive: 'būti', present: 'yra', past: 'buvo' }],
    genders: { dėdė: 'masculine' },
    adjectives: ['raudonas'],
    checkedByHand: ['katytė'],
  },
};
const TOPIC = 'course/level-1/skills/pirma.yaml';

let root;
const text = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const put = (file, content) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};
const lines = (change) => SOURCE.lines.map((line) => change(structuredClone(line)));

test.beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'course-files-'));
  put('course/course.yaml', 'Modules:\n  - level-1\n');
  put('course/level-1/module.yaml', MODULE);
  put(TOPIC, LETTERS);
  put('rules/lexicon.yaml', LEXICON);
});
test.afterEach(() => fs.rmSync(root, { recursive: true }));

test('the same course leaves every letter as it was', () => {
  files.writeCourse(root, SOURCE);
  assert.equal(text(TOPIC), LETTERS);
  assert.equal(text('course/level-1/module.yaml'), MODULE);
  assert.equal(text('rules/lexicon.yaml'), LEXICON);
});

test('a correction changes one line of its file', () => {
  files.writeCourse(root, {
    ...SOURCE,
    lines: lines((line) => {
      if (line.id === 'p-suo') line.content.translation = 'Here is the dog.';
      return line;
    }),
  });
  assert.equal(text(TOPIC), LETTERS.replace('Here is a dog.', 'Here is the dog.'));
});

test('the syllables of a word go under it', () => {
  const said = lines((line) => {
    if (line.id === 'w-suo') line.content.syllables = 'ŠUO';
    return line;
  });
  files.writeCourse(root, { ...SOURCE, lines: said });
  assert.equal(text(TOPIC), LETTERS.replace('Word: šuo\n', 'Word: šuo\n    Syllables: ŠUO\n'));
});

test('a pair goes into a list of its own, and the brackets stay', () => {
  const content = {
    kind: 'pair',
    text: '[Šunį] mato katė.',
    translation: 'The cat [sees] the dog.',
    ...{ who: 'w-kate', whom: 'w-suo' },
  };
  files.writeCourse(root, { ...SOURCE, lines: [...SOURCE.lines, { id: 'r-1', topicId: 'raides', content }] });
  assert.equal(
    text(TOPIC),
    `${LETTERS}Pairs:
  - Id: r-1
    Phrase: '[Šunį] mato katė.'
    Translation: The cat [sees] the dog.
    Who: w-kate
    Whom: w-suo
`,
  );
});

test('a number goes into a list of its own, and stays a text', () => {
  const content = { kind: 'number', text: 'Penkiolika.', translation: 'Fifteen.', shows: '15' };
  files.writeCourse(root, { ...SOURCE, lines: [...SOURCE.lines, { id: 'n-1', topicId: 'raides', content }] });
  assert.equal(
    text(TOPIC),
    `${LETTERS}Numbers:
  - Id: n-1
    Phrase: Penkiolika.
    Translation: Fifteen.
    Shows: '15'
`,
  );
});

test('a talk goes into a list of its own, with its people, its lines and its questions', () => {
  const content = {
    kind: 'talk',
    translation: 'At the café',
    people: [
      { name: 'The waiter', voice: 'zilvinas' },
      { name: 'Ona', voice: 'rima' },
    ],
    turns: [
      { who: 'The waiter', text: 'Su pienu?', translation: 'With milk?' },
      { who: 'Ona', text: 'Be pieno.', translation: 'Without milk.' },
    ],
    questions: [
      { kind: 'meaning', question: 'What does Ona want?', answer: 'Tea', wrong: ['Milk', 'Coffee'] },
      { kind: 'reply', replyTo: 1, wrong: ['Labas.', 'Ačiū.'] },
    ],
  };
  files.writeCourse(root, { ...SOURCE, lines: [...SOURCE.lines, { id: 's-1', topicId: 'raides', content }] });
  assert.equal(
    text(TOPIC),
    `${LETTERS}Talks:
  - Id: s-1
    Translation: At the café
    People:
      - Name: The waiter
        Voice: zilvinas
      - Name: Ona
        Voice: rima
    Turns:
      - Who: The waiter
        Phrase: Su pienu?
        Translation: With milk?
      - Who: Ona
        Phrase: Be pieno.
        Translation: Without milk.
    Questions:
      - Question: What does Ona want?
        Answer: Tea
        Wrong:
          - Milk
          - Coffee
      - Reply to: 1
        Wrong:
          - Labas.
          - Ačiū.
`,
  );
});

test('a table goes into a list of its own', () => {
  const table = { kind: 'table', text: 'būti', translation: 'to be', form: 'prs' };
  files.writeCourse(root, {
    ...SOURCE,
    lines: [...SOURCE.lines, { id: 't-buti', topicId: 'raides', content: table }],
  });
  assert.equal(
    text(TOPIC),
    `${LETTERS}Tables:
  - Id: t-buti
    Word: būti
    Translation: to be
    Form: prs
`,
  );
});

test('a word that was allowed goes to the end, and away again, and the comments stay', () => {
  const lexicon = { ...SOURCE.lexicon, checkedByHand: ['katytė', 'Rima'] };
  files.writeCourse(root, { ...SOURCE, lexicon });
  assert.equal(text('rules/lexicon.yaml'), `${LEXICON}  - Rima\n`);
  files.writeCourse(root, { ...SOURCE, lexicon: { ...lexicon, checkedByHand: ['Rima'] } });
  assert.equal(text('rules/lexicon.yaml'), LEXICON.replace(/ {2}- katytė.*\n/, '  - Rima\n'));
});

test('a dictionary that changed in another way is right, but loses its comments', () => {
  const lexicon = { ...SOURCE.lexicon, genders: { ...SOURCE.lexicon.genders, dantis: 'masculine' } };
  files.writeCourse(root, { ...SOURCE, lexicon });
  assert.match(text('rules/lexicon.yaml'), /^Verbs:[^#]*dantis: m\n[^#]*- katytė\n$/);
});

test('a new topic gets a file, and one that is gone loses it', () => {
  const [topic] = SOURCE.topics;
  files.writeCourse(root, {
    ...SOURCE,
    topics: [{ ...topic, id: 'naujas' }],
    lines: SOURCE.lines.map((line) => ({ ...line, topicId: 'naujas' })),
  });
  assert.deepEqual(fs.readdirSync(path.join(root, 'course/level-1/skills')), ['naujas.yaml']);
  assert.match(text('course/level-1/module.yaml'), /Skills:\n {2}- naujas.yaml\n$/);
});

test('another number of levels is a reason to stop', () => {
  assert.throws(() => files.writeCourse(root, { ...SOURCE, levels: [] }), /has 0 levels/);
});

test('a text gets the recording that it has on the live site, and one that is not live yet keeps its own', () => {
  files.writeRecordings(root, { šuo: { hash: 'a', voice: 'will' }, naujas: { hash: 'b', voice: 'alice' } });
  files.addRecordings(root, [{ text: 'šuo', hash: 'c', voice: 'rima', number: null }]);
  assert.match(
    text('course/recordings.yaml'),
    /^#.*\n#.*\nnaujas: \{hash: b, voice: alice\}\nšuo: \{hash: c, voice: rima\}\n$/,
  );
});

test('the line of a talk gets one for each voice, in a file that is only there when it is needed', () => {
  const file = path.join(root, 'course/recordings-by-voice.yaml');
  files.addRecordingsByVoice(root, []);
  assert.equal(fs.existsSync(file), false);

  const one = (voice, hash) => ({ text: 'šuo', hash, voice, way: 'alone', number: null });
  files.addRecordingsByVoice(root, [one('zilvinas', 'a'), one('rima', 'b')]);
  files.addRecordingsByVoice(root, [one('zilvinas', 'c')]);
  assert.match(
    text('course/recordings-by-voice.yaml'),
    /^(#.*\n){2}šuo: \[\{hash: b, voice: rima, way: alone\}, \{hash: c, voice: zilvinas, way: alone\}\]\n$/,
  );
});

test('a line of a talk can be a word that JavaScript knows too', () => {
  const recording = { text: 'constructor', hash: 'a', voice: 'rima', way: 'alone', number: null };
  files.addRecordingsByVoice(root, [recording]);
  assert.match(
    text('course/recordings-by-voice.yaml'),
    /\nconstructor: \[\{hash: a, voice: rima, way: alone\}\]\n$/,
  );
});

test('the version is remembered', () => {
  assert.equal(files.readVersion(root), null);
  files.writeVersion(root, { Newest: 13, Live: 11 });
  assert.deepEqual(files.readVersion(root), { Newest: 13, Live: 11 });
});
