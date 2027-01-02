// Copies the course from the live site into course/ and rules/, one commit for each version that git doesn't have yet, and
// one for the recordings. GitHub runs this once a day and opens a pull request (.github/workflows/back-to-git.yml).
// node tools/back-to-git.js <Gandrius.Api.dll> [https://gandrius.lt]
// While the course still comes from git, it only tries out whether the live version can be written and read again.
const { execFileSync, spawnSync } = require('node:child_process'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  files = require('./course-files.js');
const [api, site = 'https://gandrius.lt'] = process.argv.slice(2),
  COPIED = ['course', 'rules'],
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'course-'));

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const hasChanged = () => git('status', '--porcelain', '--', ...COPIED) !== '';

async function ask(address, { orNull = false } = {}) {
  const answer = await fetch(`${site}/api/${address}`);
  if (orNull && answer.status === 404) return null;
  if (!answer.ok) throw new Error(`${site}/api/${address} says ${answer.status}`);
  return answer.json();
}

/** Writes the files, and lets the API read them again. It has to find the same course, or the copy is worth nothing. */
async function copy(version) {
  const source = await ask(`course/releases/${version}/source`);
  const file = path.join(temporary, `${version}.json`);
  fs.writeFileSync(file, JSON.stringify(source));
  files.writeCourse('.', source);
  const { status, stdout, stderr } = spawnSync('dotnet', [api, 'compare', '.', file], { encoding: 'utf8' });
  if (status !== 0) throw new Error(`Version ${version} can't be copied: ${stdout ?? ''}${stderr ?? ''}`);
  console.log(`Version ${version}: ${stdout.trim()}`);
}

function commit(message) {
  if (!hasChanged()) return;
  git('add', '--', ...COPIED);
  git('commit', '--quiet', '-m', message);
  console.log(`Committed: ${message}`);
}

/** One commit for each version that git doesn't have, and one more when an earlier version is live again. */
async function copyVersions({ versions, live, lastFromGit }, before) {
  // Up to that one, git has them already, as the commits that they were made from.
  let newest = before?.Newest ?? lastFromGit;
  for (const version of versions.filter((version) => version > newest)) {
    await copy(version);
    newest = version;
    files.writeVersion('.', { Newest: newest, Live: version });
    commit(`Copy version ${version} of the course from the admin panel`);
  }
  if (files.readVersion('.')?.Live !== live) {
    await copy(live);
    files.writeVersion('.', { Newest: newest, Live: live });
    commit(`Copy version ${live} of the course again, because it is the live one`);
  }
}

async function tryOut(live) {
  await copy(live);
  console.log(git('diff', '--stat', '--', ...COPIED) || 'It is the same as here.');
  git('restore', '--', ...COPIED);
  git('clean', '--quiet', '--force', '--', ...COPIED);
  console.log('That was only to try it out, because the course still comes from git.');
}

async function main() {
  if (!api) throw new Error('Needs the API: node tools/back-to-git.js <Gandrius.Api.dll> [address]');
  if (hasChanged())
    throw new Error('course/ or rules/ has changes that no commit has. This would write over them.');

  const before = files.readVersion('.');
  const releases = await ask('course/releases', { orNull: before === null });
  if (releases === null)
    console.log(`${site} can't say yet which versions it has. It can after the next release.`);
  else if (releases.lastFromGit !== null) await copyVersions(releases, before);
  else if (releases.versions.includes(releases.live)) await tryOut(releases.live);
  else console.log('The live version is older than its source, so there is nothing to try out yet.');

  files.addRecordings('.', await ask('recordings'));
  // The live site has this list only after the next release.
  files.addRecordingsByVoice('.', (await ask('recordings/talks', { orNull: true })) ?? []);
  commit('Copy which recording each text has from the live site');
}

main()
  .catch((problem) => {
    console.error(problem.message);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
