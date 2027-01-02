// Writes the files of the course from what the API says, in the form that they have already. What didn't change stays the
// same to the letter, so a pull request only shows the corrections.
const fs = require('node:fs'),
  path = require('node:path'),
  { isDeepStrictEqual } = require('node:util'),
  Y = require('js-yaml');

const read = (file) => Y.load(fs.readFileSync(file, 'utf8'));
const dump = (value, options) => Y.dump(value, { lineWidth: -1, ...options });

/** Only when it says something else, because a file that people wrote can have comments. */
function write(file, value, text = dump(value)) {
  if (!fs.existsSync(file) || !isDeepStrictEqual(read(file), value)) fs.writeFileSync(file, text);
}

/**
 * Makes course/ and rules/lexicon.yaml in the folder the same as the source of a version. What only the files know, such as
 * the colours of a level, stays.
 */
function writeCourse(root, { levels, topics, lines, lexicon }) {
  const folders = read(path.join(root, 'course/course.yaml')).Modules;
  if (folders.length !== levels.length)
    throw new Error(`The course has ${levels.length} levels, but course/course.yaml has ${folders.length}.`);
  const linesOf = Map.groupBy(lines, ({ topicId }) => topicId);
  const known = new Map(
    folders.flatMap((level) => {
      const folder = path.join(root, 'course', level, 'skills');
      return fs.readdirSync(folder).map((name) => {
        const file = path.join(folder, name);
        const old = read(file);
        return [old.Skill.Id, { name, file, old }];
      });
    }),
  );
  for (const [i, { number, name }] of levels.entries()) {
    const folder = path.join(root, 'course', folders[i]);
    const names = topics
      .filter(({ level }) => level === number)
      .map((topic) => {
        const before = known.get(topic.id);
        const file = path.join(folder, 'skills', before?.name ?? `${topic.id}.yaml`);
        if (before?.file === file) known.delete(topic.id);
        write(file, inOrderOf(before?.old, topicFile(topic, linesOf.get(topic.id) ?? [])));
        return path.basename(file);
      });
    const file = path.join(folder, 'module.yaml');
    const old = read(file);
    write(file, { ...old, Module: { ...old.Module, Translation: name }, Skills: names });
  }
  // What is left was taken out of the course, or has moved to another level.
  for (const { file } of known.values()) fs.rmSync(file);
  writeLexicon(path.join(root, 'rules/lexicon.yaml'), lexicon);
}

const topicFile = ({ id, description, lessons, practice }, lines) => {
  const all = (kinds, entry) =>
    lines.filter(({ content }) => kinds.includes(content.kind)).map((line) => entry(line.id, line.content));
  return leaveOutEmpty({
    Skill: {
      Id: id,
      Name: description.name,
      Translation: description.translation,
      Grammar: description.grammar,
      Source: description.source,
    },
    'New words': all(['word'], (Id, { text, translation, syllables }) => ({
      Id,
      Word: text,
      ...(syllables && { Syllables: syllables }),
      Translation: translation,
    })),
    Phrases: all(['phrase'], (Id, { text, translation, alternatives, decoys }) =>
      leaveOutEmpty({
        Id,
        Phrase: text,
        Translation: translation,
        'Alternative versions': alternatives,
        Decoys: decoys,
      }),
    ),
    Drills: all(['drill', 'frame'], drillEntry),
    Tables: all(['table'], (Id, { text, translation, form }) => ({
      Id,
      Word: text,
      Translation: translation,
      Form: form,
    })),
    Pairs: all(['pair'], (Id, { text, translation, who, whom }) => ({
      Id,
      Phrase: text,
      Translation: translation,
      Who: who,
      Whom: whom,
    })),
    Numbers: all(['number'], (Id, { text, translation, shows }) => ({
      Id,
      Phrase: text,
      Translation: translation,
      Shows: shows,
    })),
    Talks: all(['talk'], (Id, { translation, people, turns, questions }) => ({
      Id,
      Translation: translation,
      People: people.map(({ name, voice }) => ({ Name: name, Voice: voice })),
      Turns: turns.map(({ who, text, translation }) => ({
        Who: who,
        Phrase: text,
        Translation: translation,
      })),
      Questions: questions.map(({ kind, question, answer, replyTo, wrong }) =>
        kind === 'reply'
          ? { 'Reply to': replyTo, Wrong: wrong }
          : { Question: question, Answer: answer, Wrong: wrong },
      ),
    })),
    Lessons: lessons,
    Practice: practice,
  });
};

const drillEntry = (Id, { kind, translation: Translation, ...drill }) =>
  kind === 'frame'
    ? leaveOutEmpty({
        Id,
        Frame: drill.frame,
        Translation,
        Rule: drill.rule,
        Avoid: drill.avoid,
        ...(drill.syllables && { Syllables: drill.syllables }),
      })
    : {
        Id,
        Phrase: drill.text,
        Translation,
        Options: drill.options.map(({ text, name }) => (name === null ? text : `${text} = ${name}`)),
        Tip: drill.tip,
        ...(drill.syllables && { Syllables: drill.syllables }),
      };

const leaveOutEmpty = (entry) =>
  Object.fromEntries(Object.entries(entry).filter(([, value]) => !Array.isArray(value) || value.length > 0));

/** Some topics have their drills first. The API doesn't know that, because it means nothing. */
const inOrderOf = (old, entry) => {
  const keys = [...new Set([...Object.keys(old ?? {}), ...Object.keys(entry)])];
  return Object.fromEntries(keys.filter((key) => key in entry).map((key) => [key, entry[key]]));
};

/** The panel only adds words that were checked by hand, so the lines of those change and the comments stay. */
function writeLexicon(file, { verbs, genders, adjectives, checkedByHand }) {
  const wanted = {
    Verbs: Object.fromEntries(verbs.map((verb) => [verb.infinitive, [verb.present, verb.past]])),
    Gender: Object.fromEntries(Object.entries(genders).map(([noun, gender]) => [noun, gender[0]])),
    Adjectives: adjectives,
    'Checked by hand': checkedByHand,
  };
  const old = read(file)['Checked by hand'] ?? [];
  const lineOf = (word) => dump([word], { indent: 2 }).trimEnd();
  const gone = old.filter((word) => !checkedByHand.includes(word)).map((word) => `  ${lineOf(word)}`);
  const kept = fs
    .readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .filter((line) => !gone.includes(line.replace(/\s+#.*$/, '')));
  const added = checkedByHand.filter((word) => !old.includes(word)).map((word) => `  ${lineOf(word)}`);
  const text = `${[...kept, ...added].join('\n')}\n`;
  write(file, wanted, isDeepStrictEqual(Y.load(text), wanted) ? text : dump(wanted));
}

const LIST = 'course/recordings.yaml';
const LIST_HEAD = `# Which recording each text has. The app plays it from /recordings/<hash>.mp3.
# A new text is added by \`node tools/recordings.js\`. A deployment never changes a text that has a recording already.
`;

const LIST_BY_VOICE = 'course/recordings-by-voice.yaml';
const LIST_BY_VOICE_HEAD = `# The recordings that were chosen for the lines of talks, where each person has a voice of their own.
# Other lines play the one in recordings.yaml. tools/back-to-git.js writes this.
`;

const readList = (root, name) => {
  const file = path.join(root, name);
  return (fs.existsSync(file) && read(file)) || {};
};
const readRecordings = (root) => readList(root, LIST);

function writeList(root, name, head, list) {
  const sorted = Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b, 'lt')));
  fs.writeFileSync(path.join(root, name), head + dump(sorted, { flowLevel: 1 }));
}
const writeRecordings = (root, list) => writeList(root, LIST, LIST_HEAD, list);

/** As the files have it: without what it doesn't have, and the text is its name. */
const entryOf = ({ text, ...recording }) =>
  Object.fromEntries(Object.entries(recording).filter(([, value]) => value !== null));

/** Puts the recordings that texts have on the live site into the list. A text that isn't live yet keeps the one it has. */
function addRecordings(root, recordings) {
  const list = readRecordings(root);
  const live = recordings.map((recording) => [recording.text, entryOf(recording)]);
  const wanted = { ...list, ...Object.fromEntries(live) };
  if (!isDeepStrictEqual(list, wanted)) writeRecordings(root, wanted);
}

/** The same for the lines of talks, where a text can have one for each voice. */
function addRecordingsByVoice(root, recordings) {
  const list = readList(root, LIST_BY_VOICE);
  const wanted = { ...list };
  for (const recording of recordings) {
    // A text can be called "constructor", which every object has.
    const old = Object.hasOwn(wanted, recording.text) ? wanted[recording.text] : [];
    const others = old.filter(({ voice }) => voice !== recording.voice);
    wanted[recording.text] = [...others, entryOf(recording)].sort((a, b) => a.voice.localeCompare(b.voice));
  }
  if (!isDeepStrictEqual(list, wanted)) writeList(root, LIST_BY_VOICE, LIST_BY_VOICE_HEAD, wanted);
}

const VERSION = 'course/version.yaml';
const VERSION_HEAD = `# Which version from the admin panel these files are a copy of. tools/back-to-git.js writes this.
`;

/** Null while the course still comes from git. */
const readVersion = (root) => {
  const file = path.join(root, VERSION);
  return fs.existsSync(file) ? read(file) : null;
};

/** The newest one has been in git already, also when an earlier one is live again. */
const writeVersion = (root, version) =>
  fs.writeFileSync(path.join(root, VERSION), VERSION_HEAD + dump(version));

module.exports = {
  writeCourse,
  readRecordings,
  writeRecordings,
  addRecordings,
  addRecordingsByVoice,
  readVersion,
  writeVersion,
};
