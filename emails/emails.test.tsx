import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { renderEmails } from './emails';

/** What the API fills in, in the emails that protect an account or the admin panel. */
const safety: Record<string, string[]> = {
  SignInCode: ['{{code}}'],
  NewPasskey: ['{{when}}', '{{where}}'],
  NewSignInWay: ['{{way}}', '{{when}}', '{{where}}'],
  TwoStepOff: ['{{when}}', '{{where}}'],
  RecoveryCodeUsed: ['{{left}}', '{{when}}', '{{where}}'],
  AccountDeleted: ['{{when}}', '{{where}}'],
  RoleGiven: ['{{by}}', '{{role}}', '{{when}}'],
  RoleTaken: ['{{by}}', '{{role}}', '{{when}}'],
  RoleChanged: ['{{by}}', '{{news}}', '{{when}}'],
};

/** The same for the emails that people choose. */
const chosen: Record<string, string[]> = {
  StreakEnds: ['{{days}}', '{{offKey}}'],
  WeeklySummary: ['{{dates}}', '{{days}}', '{{newLines}}', '{{offKey}}', '{{ready}}', '{{xp}}'],
  BeenAway: ['{{english}}', '{{lithuanian}}', '{{offKey}}'],
};

const values: Record<string, string[]> = { ...safety, ...chosen, Welcome: [] };

/** Only pictures in the summary, whose text has the number of days. */
const weekdays = /\{\{(mon|tues|wednes|thurs|fri|satur|sun)day\}\}/g;

for (const { name, files } of await renderEmails()) {
  const html = files['body.html'];
  const text = files['body.txt'];

  test(`${name}: the page and the text both have every value`, () => {
    const found = (content: string) => [...new Set(content.match(/\{\{.*?\}\}/g))].sort();
    assert.deepEqual(found(html.replace(weekdays, '')), values[name]);
    assert.deepEqual(found(text), values[name]);
  });

  // People learn to distrust a link in an email about signing in.
  if (name in safety)
    test(`${name}: no links`, () => {
      assert.doesNotMatch(html, /<a\b|href=/);
      assert.doesNotMatch(text, /https?:/);
    });

  if (name in chosen)
    test(`${name}: can be switched off`, () => {
      assert.match(html, /<a\s[^>]*href="[^"]*\/emails\/off\/\{\{offKey\}\}\/(streak|week|away)\?/);
    });

  if (!(name in safety))
    test(`${name}: every link says where it is`, () => {
      const links = [...html.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map(
        ([, href = '']) => new URL(href.replaceAll('&amp;', '&')),
      );
      assert.deepEqual(
        links.map(({ searchParams }) => Object.fromEntries(searchParams)),
        [
          { email: name, link: 'button' },
          { email: name, link: 'footer' },
        ],
      );
      for (const { origin, pathname } of links) {
        assert.equal(origin, 'https://gandrius.povilaskirna.com');
        assert.ok(text.includes(`${origin}${decodeURI(pathname)}?email=${name}&link=`), pathname);
      }
    });

  test(`${name}: every picture is there`, () => {
    const pictures = [...html.matchAll(/\/email\/([^"]+\.png)/g)].flatMap(([, file = '']) =>
      file.includes('{{') ? ['day-done.png', 'day-missed.png'] : [file],
    );
    assert.ok(pictures.length > 0);
    for (const file of pictures)
      assert.ok(existsSync(join(import.meta.dirname, '../web/public/email', file)), file);
  });

  test(`${name}: small enough that Gmail shows all of it`, () => {
    assert.ok(Buffer.byteLength(html) < 100_000);
  });
}

test('the code can be read in the inbox', async () => {
  const [code] = await renderEmails();
  assert.equal(code?.files['subject.txt'], '{{code}} is your Gandrius code');
});
