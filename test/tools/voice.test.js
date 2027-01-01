const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process');

const tool = path.join(__dirname, '../../tools/voice.js');

test('A line that Rima or the admin panel has spoken already is not paid for again', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-'));
  for (const name of ['app', 'course']) fs.mkdirSync(path.join(folder, name));
  fs.writeFileSync(
    path.join(folder, 'app/course.js'),
    `const ITEMS = [{ id: 'a', lt: 'Kur mano katė?' }, { id: 'b', lt: 'Čia katė.' }, { id: 'c', lt: 'Labas rytas!' }];
     const BOOKS = [{ t: [{ ls: [['a', 'b', 'c']] }] }];`,
  );
  fs.writeFileSync(
    path.join(folder, 'course/recordings.yaml'),
    'kur mano katė: {hash: a, voice: rima, way: alone, number: 1}\nčia katė: {hash: b, voice: rima, way: alone}\n',
  );

  // With no credits to spend it only says what it would make.
  const { stdout } = spawnSync(process.execPath, [tool, '1', '0'], { cwd: folder, encoding: 'utf8' });
  fs.rmSync(folder, { recursive: true });

  assert.match(stdout, /^1 lines to make in 1 requests/);
});
