import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { renderEmails } from './emails';

/** What the API fills in, in the emails that protect an account. */
const safety: Record<string, string[]> = {
  SignInCode: ['{{code}}'],
  NewPasskey: ['{{when}}', '{{where}}'],
  NewSignInWay: ['{{way}}', '{{when}}', '{{where}}'],
  TwoStepOff: ['{{when}}', '{{where}}'],
  RecoveryCodeUsed: ['{{left}}', '{{when}}', '{{where}}'],
  AccountDeleted: ['{{when}}', '{{where}}'],
};

/** The same for the emails that people choose. */
const chosen: Record<string, string[]> = {
  StreakEnds: ['{{days}}', '{{switchOff}}'],
  WeeklySummary: ['{{dates}}', '{{days}}', '{{newLines}}', '{{ready}}', '{{switchOff}}', '{{xp}}'],
  BeenAway: ['{{english}}', '{{lithuanian}}', '{{switchOff}}'],
};

const values: Record<string, string[]> = { ...safety, ...chosen, Welcome: ['{{emailSettings}}'] };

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

  // Resend rewrites links to count clicks. In an email about signing in, a strange address looks like a trick.
  if (name in safety)
    test(`${name}: no links`, () => {
      assert.doesNotMatch(html, /<a\b|href=/);
      assert.doesNotMatch(text, /https?:/);
    });

  if (name in chosen)
    test(`${name}: can be switched off`, () => {
      assert.match(html, /<a\s[^>]*href="\{\{switchOff\}\}"/);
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
