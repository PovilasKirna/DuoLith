import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { sep } from 'node:path';
import { expect, test } from 'vitest';

/* registry.json lets other projects install ui/. This keeps it in step with the files it lists. */

type Item = {
  name: string;
  dependencies?: string[];
  registryDependencies?: string[];
  files: { path: string }[];
};
const { items } = JSON.parse(readFileSync('registry.json', 'utf8')) as { items: Item[] };
const byName = new Map(items.map((item) => [item.name, item]));

/** An item and everything that is installed with it. */
function withNeeds(name: string): Item[] {
  const item = byName.get(name);
  if (!item) throw new Error(`No item ${name} in registry.json`);
  const needs = item.registryDependencies ?? [];
  return [item, ...needs.flatMap((address) => withNeeds(address.replace('PovilasKirna/Gandrius/', '')))];
}

test.each(items.map((item) => item.name))('%s installs with everything it imports', (name) => {
  const installed = withNeeds(name);
  const files = installed.flatMap((item) => item.files.map((file) => file.path));
  const packages = ['react', ...installed.flatMap((item) => item.dependencies ?? [])];
  for (const { path } of byName.get(name)?.files ?? []) {
    const code = readFileSync(path, 'utf8');
    for (const [, from = ''] of path.endsWith('.css') ? [] : code.matchAll(/ from '(.+)'/g)) {
      const local = from.replace(/^@\//, 'web/src/').replace(/^\.\//, 'web/src/ui/');
      if (local === from) expect(packages, path).toContain(from);
      else expect(files, path).toContain([`${local}.tsx`, `${local}.ts`].find(existsSync));
    }
  }
});

test('every component is in the registry, except those with the stork or the course’s drawings', () => {
  const ours = ['Bubble.tsx', 'Picture.tsx', 'Screen.tsx', 'Stork.tsx'];
  const listed = items.flatMap((item) => item.files.map((file) => file.path));
  const components = readdirSync('web/src/ui').filter(
    (name) => !name.includes('.test.') && !ours.includes(name),
  );
  for (const name of components) expect(listed).toContain(`web/src/ui/${name}`);
});

test('a full page is a Screen, which has its buttons where people expect them', () => {
  // The tabs, the player of the lessons, and the first page with its picture have a layout of their own.
  const others = ['layout/Shell.tsx', 'onboarding/Welcome.tsx', 'player/LessonPlayer.tsx', 'ui/Screen.tsx'];
  const own = readdirSync('web/src', { recursive: true, encoding: 'utf8' })
    .map((path) => path.replaceAll(sep, '/'))
    .filter((path) => path.endsWith('.tsx') && !path.includes('.test.'))
    .filter((path) => readFileSync(`web/src/${path}`, 'utf8').includes('<main'));
  expect(own.sort()).toEqual(others);
});

test('pages use the components instead of making their own controls', () => {
  const own = readdirSync('web/src', { recursive: true, encoding: 'utf8' })
    .map((path) => path.replaceAll(sep, '/'))
    .filter((path) => path.endsWith('.tsx') && !path.includes('.test.') && !path.startsWith('ui/'))
    .filter((path) =>
      /<(button|input|select|textarea|dialog)\b|from '(radix-ui|input-otp)'/.test(
        readFileSync(`web/src/${path}`, 'utf8'),
      ),
    );
  expect(own).toEqual([]);
});
