import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderEmails } from './emails';

/** What the API fills in, in each email. */
const values: Record<string, string[]> = {
  SignInCode: ['{{code}}'],
  NewPasskey: ['{{when}}', '{{where}}'],
  NewSignInWay: ['{{way}}', '{{when}}', '{{where}}'],
  TwoStepOff: ['{{when}}', '{{where}}'],
  RecoveryCodeUsed: ['{{left}}', '{{when}}', '{{where}}'],
  AccountDeleted: ['{{when}}', '{{where}}'],
};

for (const { name, files } of await renderEmails()) {
  const html = files['body.html'];
  const text = files['body.txt'];

  test(`${name}: the page and the text both have every value`, () => {
    const found = (content: string) => [...new Set(content.match(/\{\{.*?\}\}/g))].sort();
    assert.deepEqual(found(html), values[name]);
    assert.deepEqual(found(text), values[name]);
  });

  // Resend rewrites links to count clicks. In an email about signing in, a strange address looks like a trick.
  test(`${name}: no links`, () => {
    assert.doesNotMatch(html, /<a\b|href=/);
    assert.doesNotMatch(text, /https?:/);
  });

  test(`${name}: small enough that Gmail shows all of it`, () => {
    assert.ok(Buffer.byteLength(html) < 100_000);
  });
}

test('the code can be read in the inbox', async () => {
  const [code] = await renderEmails();
  assert.equal(code?.files['subject.txt'], '{{code}} is your Gandrius code');
});
