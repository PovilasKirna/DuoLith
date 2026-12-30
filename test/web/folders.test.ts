import { readdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from 'vitest';

const testsIn = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((path) => /\.(test|spec)\./.test(path));

test('no test hides in web/src, where nothing runs it', () => {
  expect(testsIn('web/src')).toEqual([]);
});

test('every test is in the folder of what it tests', () => {
  const tests = testsIn('test/web');
  expect(tests.length).toBeGreaterThan(40);
  for (const path of tests) {
    const folder = statSync(`web/src/${dirname(path)}`, { throwIfNoEntry: false });
    expect(folder?.isDirectory(), path).toBe(true);
  }
});
