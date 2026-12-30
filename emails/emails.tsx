import type { ReactElement } from 'react';
import { pretty, render } from 'react-email';
import { AccountDeleted, subject as accountDeletedSubject } from './templates/AccountDeleted';
import { NewPasskey, subject as newPasskeySubject } from './templates/NewPasskey';
import { NewSignInWay, subject as newSignInWaySubject } from './templates/NewSignInWay';
import { RecoveryCodeUsed, subject as recoveryCodeUsedSubject } from './templates/RecoveryCodeUsed';
import { SignInCode, subject as signInCodeSubject } from './templates/SignInCode';
import { TwoStepOff, subject as twoStepOffSubject } from './templates/TwoStepOff';

/** The API puts the real values in the place of these. */
const code = '{{code}}';
const when = '{{when}}';
const where = '{{where}}';
const left = '{{left}}';
const way = '{{way}}';

const emails = [
  { name: 'SignInCode', subject: signInCodeSubject({ code }), body: <SignInCode code={code} /> },
  { name: 'NewPasskey', subject: newPasskeySubject(), body: <NewPasskey when={when} where={where} /> },
  {
    name: 'NewSignInWay',
    subject: newSignInWaySubject(),
    body: <NewSignInWay way={way} when={when} where={where} />,
  },
  { name: 'TwoStepOff', subject: twoStepOffSubject(), body: <TwoStepOff when={when} where={where} /> },
  {
    name: 'RecoveryCodeUsed',
    subject: recoveryCodeUsedSubject(),
    body: <RecoveryCodeUsed when={when} where={where} left={left} />,
  },
  {
    name: 'AccountDeleted',
    subject: accountDeletedSubject(),
    body: <AccountDeleted when={when} where={where} />,
  },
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
