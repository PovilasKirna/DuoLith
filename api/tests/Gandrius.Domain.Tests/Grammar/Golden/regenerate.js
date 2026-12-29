/* Writes drills.json: every generated drill in the course, exactly as the JavaScript build worked it out.
   Run it from the repository root after changing a Frame in course/:

     npm ci && npm run content && node api/tests/Gandrius.Domain.Tests/Grammar/Golden/regenerate.js

   It only works while tools/build.js still builds the course. */
const fs = require('fs'), path = require('path'), yaml = require(require.resolve('js-yaml', { paths: [process.cwd()] }));

const read = file => fs.readFileSync(file, 'utf8');
const items = Function(read('app/course.js') + ';return ITEMS')();
const built = new Map(items.map(item => [item.id, item]));

const drills = [];
for (const level of yaml.load(read('course/course.yaml')).Modules)
  for (const skill of yaml.load(read(`course/${level}/module.yaml`)).Skills)
    for (const { Id, Frame, Rule, Avoid = [] } of yaml.load(read(`course/${level}/skills/${skill}`)).Drills ?? [])
      if (Frame) {
        const { lt, opts, tip } = built.get(Id);
        drills.push({ id: Id, frame: Frame, rule: Rule, avoid: Avoid, text: lt, options: opts, tip });
      }

const lines = drills.map(drill => '  ' + JSON.stringify(drill));
fs.writeFileSync(path.join(__dirname, 'drills.json'), `[\n${lines.join(',\n')}\n]\n`);
console.log(`${drills.length} drills`);
