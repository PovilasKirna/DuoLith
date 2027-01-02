// Says how many words someone knows after each level, for the table in docs/learning.md. It's a rough count: two words with
// a form in common can count as one, and a word that the list of forms doesn't have is recognised by its first letters.
const fs = require('node:fs'),
  path = require('node:path'),
  Y = require('js-yaml');
const root = path.join(__dirname, '..'),
  read = (file) => fs.readFileSync(path.join(root, file), 'utf8'),
  wordsIn = (text) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** The words that each form can be of. */
const wordsOf = new Map();
for (const line of read('data/unimorph-lit.tsv').split('\n')) {
  const [word, form] = line.toLowerCase().split('\t');
  if (form) for (const each of [word, form]) wordsOf.set(each, (wordsOf.get(each) ?? new Set()).add(word));
}
const nameOf = (form) => {
  const words = wordsOf.get(form) ?? wordsOf.get(form.replace(/^ne/, ''));
  return words ? [...words].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0] : form.slice(0, 5);
};

// What the build makes of the course, because that has the drills with their endings and no lines that wait.
const { items } = JSON.parse(read('web/src/content/course.json')),
  textsOf = new Map(
    items.map(({ id, lt, turns = [{ lt }] }) => [id, turns.map((said) => said.lt.replace(/[[\]]/g, ''))]),
  ),
  known = new Set();
for (const [i, name] of Y.load(read('course/course.yaml')).Modules.entries()) {
  const sentences = [];
  for (const file of Y.load(read(`course/${name}/module.yaml`)).Skills) {
    const { Lessons, Practice = [] } = Y.load(read(`course/${name}/skills/${file}`));
    for (const text of [...Lessons, ...Practice].flat().flatMap((id) => textsOf.get(id) ?? [])) {
      const words = wordsIn(text);
      for (const word of words) known.add(nameOf(word));
      if (words.length > 1) sentences.push(words.length);
    }
  }
  const average = sentences.reduce((sum, length) => sum + length, 0) / sentences.length;
  console.log(
    `Level ${i + 1}: about ${known.size} words so far, and ${average.toFixed(1)} words in a sentence`,
  );
}
