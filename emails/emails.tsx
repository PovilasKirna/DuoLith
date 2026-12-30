import type { ReactElement } from 'react';
import { pretty, render } from 'react-email';
import { NewPasskey, subject as newPasskeySubject } from './templates/NewPasskey';
import { SignInCode, subject as signInCodeSubject } from './templates/SignInCode';

/** The API puts the real values in the place of these. */
const code = '{{code}}';
const when = '{{when}}';
const where = '{{where}}';

const emails = [
  { name: 'SignInCode', subject: signInCodeSubject({ code }), body: <SignInCode code={code} /> },
  { name: 'NewPasskey', subject: newPasskeySubject(), body: <NewPasskey when={when} where={where} /> },
];

/** The text version writes titles in capitals otherwise. */
const title = { selector: 'h1', options: { uppercase: false } };

/** Every email as the files that the API reads. */
export const renderEmails = () => Promise.all(emails.map(renderEmail));

async function renderEmail({ name, subject, body }: { name: string; subject: string; body: ReactElement }) {
  const [html, text] = await Promise.all([
    render(body).then(pretty),
    render(body, { plainText: true, htmlToTextOptions: { wordwrap: false, selectors: [title] } }),
  ]);
  return { name, files: { 'subject.txt': subject, 'body.html': html.trim(), 'body.txt': text } };
}
