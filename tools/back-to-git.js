// Copies the course from the live site into course/ and rules/, one commit for each version that git doesn't have yet, and
// one for the recordings. GitHub runs this once a day and opens a pull request (.github/workflows/back-to-git.yml).
// node tools/back-to-git.js <Gandrius.Api.dll> [https://gandrius.povilaskirna.com]
// While the course still comes from git, it only tries out whether the live version can be written and read again.
const { execFileSync } = require('node:child_process'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  files = require('./course-files.js');
const [api, site = 'https://gandrius.povilaskirna.com'] = process.argv.slice(2),
  COPIED = ['course', 'rules'],
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'course-'));

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const hasChanged = () => git('status', '--porcelain', '--', ...COPIED) !== '';

async function ask(address) {
  const answer = await fetch(`${site}/api/${address}`);
  if (!answer.ok) throw new Error(`${site}/api/${address} says ${answer.status}`);
  return answer.json();
}

/** Writes the files, and lets the API read them again. It has to find the same course, or the copy is worth nothing. */
async function copy(version) {
  const source = await ask(`course/releases/${version}/source`);
  const file = path.join(temporary, `${version}.json`);
  fs.writeFileSync(file, JSON.stringify(source));
  files.writeCourse('.', source);
  const found = execFileSync('dotnet', [api, 'compare', '.', file], { encoding: 'utf8' });
  console.log(`Version ${version}: ${found.trim()}`);
}

function commit(message) {
  if (!hasChanged()) return;
  git('add', '--', ...COPIED);
  git('commit', '--quiet', '-m', message);
  console.log(`Committed: ${message}`);
}

async function main() {
  if (!api) throw new Error('Needs the API: node tools/back-to-git.js <Gandrius.Api.dll> [address]');
  if (hasChanged())
    throw new Error('course/ or rules/ has changes that no commit has. This would write over them.');
  const { versions, live, isEditedInPanel } = await ask('course/releases');

  if (isEditedInPanel) {
    const before = files.readVersion('.');
    // The versions from before the panel are in git already, as the commits that they were made from.
    const missing = before ? versions.filter((version) => version > before.Newest) : [live];
    const newest = Math.max(before?.Newest ?? live, ...missing);
    for (const version of missing) {
      await copy(version);
      files.writeVersion('.', { Newest: version, Live: version });
      commit(`Copy version ${version} of the course from the admin panel`);
    }
    if (files.readVersion('.').Live !== live) {
      await copy(live);
      files.writeVersion('.', { Newest: newest, Live: live });
      commit(`Go back to version ${live} of the course, as the live site did`);
    }
  } else if (versions.includes(live)) {
    await copy(live);
    console.log(git('diff', '--stat', '--', ...COPIED) || 'It is the same as here.');
    git('restore', '--', ...COPIED);
    git('clean', '--quiet', '--force', '--', ...COPIED);
    console.log('That was only to try it out, because the course still comes from git.');
  } else {
    console.log('The live version is older than its source, so there is nothing to try out yet.');
  }

  files.addRecordings('.', await ask('recordings'));
  commit('Copy which recording each text has from the live site');
}

main()
  .catch((problem) => {
    console.error(problem.message);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
