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
  const ours = ['Bubble.tsx', 'Picture.tsx', 'Scene.tsx', 'Screen.tsx', 'Stork.tsx', 'StorkParts.tsx'];
  const listed = items.flatMap((item) => item.files.map((file) => file.path));
  const components = readdirSync('web/src/ui').filter((name) => !ours.includes(name));
  for (const name of components) expect(listed).toContain(`web/src/ui/${name}`);
});

test('a full page is a Screen, which has its buttons where people expect them', () => {
  // The tabs, the admin panel, the player of the lessons and its cards, the front page and the guides have a layout of their own.
  const others = [
    'admin/AdminFrame.tsx',
    'layout/Shell.tsx',
    'player/CardScreen.tsx',
    'player/LessonPlayer.tsx',
    'site/FrontPage.tsx',
    'site/GuidesPage.tsx',
    'site/guides/GuidePage.tsx',
    'ui/Screen.tsx',
  ];
  const own = readdirSync('web/src', { recursive: true, encoding: 'utf8' })
    .map((path) => path.replaceAll(sep, '/'))
    .filter((path) => path.endsWith('.tsx'))
    .filter((path) => readFileSync(`web/src/${path}`, 'utf8').includes('<main'));
  expect(own.sort()).toEqual(others);
});

test('pages use the components instead of making their own controls', () => {
  const own = readdirSync('web/src', { recursive: true, encoding: 'utf8' })
    .map((path) => path.replaceAll(sep, '/'))
    .filter((path) => path.endsWith('.tsx') && !path.startsWith('ui/'))
    .filter((path) =>
      /<(button|input|select|textarea|dialog)\b|from '(radix-ui|input-otp)'/.test(
        readFileSync(`web/src/${path}`, 'utf8'),
      ),
    );
  expect(own).toEqual([]);
});

test('pages place a button, and leave its size, spacing and letters to ui/Button', () => {
  // Small controls in a bar, where there's little room.
  const bars = ['layout/SidePanel.tsx', 'layout/Stats.tsx', 'layout/TopBar.tsx', 'pages/TopicSection.tsx'];
  const own = readdirSync('web/src', { recursive: true, encoding: 'utf8' })
    .map((path) => path.replaceAll(sep, '/'))
    .filter((path) => path.endsWith('.tsx') && !path.startsWith('ui/'))
    .filter((path) => {
      const code = readFileSync(`web/src/${path}`, 'utf8');
      const looks = [...code.matchAll(/<(?:Main|Google)?Button\b[^>]*?className="([^"]*)"/g)];
      return looks.some(([, look = '']) =>
        /(^|[\s:])-?((p[xytrbl]?|m[ytb]|h|min-h|w|min-w|size|gap|rounded|font|border|shadow)-|text-(xs|sm|base|lg|\d?xl)\b)/.test(
          look.replace('mt-auto', ''),
        ),
      );
    });
  expect(own.sort()).toEqual(bars);
});
