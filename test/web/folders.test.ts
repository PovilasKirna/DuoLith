import { existsSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from 'vitest';

const filesIn = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' });

test('no test hides in web/src, where nothing runs it', () => {
  expect(filesIn('web/src').filter((path) => /\.(test|spec)\./.test(path))).toEqual([]);
});

test('every test is in the folder of what it tests', () => {
  const tests = filesIn('test/web').filter((path) => path.includes('.test.'));
  expect(tests.length).toBeGreaterThan(40);
  for (const path of tests) expect(existsSync(`web/src/${dirname(path)}`), path).toBe(true);
});
