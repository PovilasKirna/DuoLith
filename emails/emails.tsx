import type { ReactElement } from 'react';
import { pretty, render } from 'react-email';
import { EmailName, type Page } from './links';
import { AccountDeleted, subject as accountDeletedSubject } from './templates/AccountDeleted';
import { BeenAway, subject as beenAwaySubject } from './templates/BeenAway';
import { NewPasskey, subject as newPasskeySubject } from './templates/NewPasskey';
import { NewSignInWay, subject as newSignInWaySubject } from './templates/NewSignInWay';
import { RecoveryCodeUsed, subject as recoveryCodeUsedSubject } from './templates/RecoveryCodeUsed';
import { RoleChanged, subject as roleChangedSubject } from './templates/RoleChanged';
import { RoleGiven, subject as roleGivenSubject } from './templates/RoleGiven';
import { RoleTaken, subject as roleTakenSubject } from './templates/RoleTaken';
import { SignInCode, subject as signInCodeSubject } from './templates/SignInCode';
import { StreakEnds, subject as streakEndsSubject } from './templates/StreakEnds';
import { TwoStepOff, subject as twoStepOffSubject } from './templates/TwoStepOff';
import { type Week, WeeklySummary, subject as weeklySummarySubject } from './templates/WeeklySummary';
import { Welcome, subject as welcomeSubject } from './templates/Welcome';

/** The API puts the real values in the place of these. */
const code = '{{code}}';
const when = '{{when}}';
const where = '{{where}}';
const left = '{{left}}';
const way = '{{way}}';
const role = '{{role}}';
const by = '{{by}}';
const news = '{{news}}';
const switchOff = (kind: 'streak' | 'week' | 'away'): Page => `/emails/off/{{offKey}}/${kind}`;
const days = '{{days}}';
const xp = '{{xp}}';
const week: Week = {
  monday: '{{monday}}',
  tuesday: '{{tuesday}}',
  wednesday: '{{wednesday}}',
  thursday: '{{thursday}}',
  friday: '{{friday}}',
  saturday: '{{saturday}}',
  sunday: '{{sunday}}',
};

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
  {
    name: 'RoleGiven',
    subject: roleGivenSubject({ role }),
    body: <RoleGiven role={role} by={by} when={when} />,
  },
  {
    name: 'RoleTaken',
    subject: roleTakenSubject({ role }),
    body: <RoleTaken role={role} by={by} when={when} />,
  },
  {
    name: 'RoleChanged',
    subject: roleChangedSubject({ news }),
    body: <RoleChanged news={news} by={by} when={when} />,
  },
  { name: 'Welcome', subject: welcomeSubject(), body: <Welcome /> },
  {
    name: 'StreakEnds',
    subject: streakEndsSubject({ days }),
    body: <StreakEnds days={days} switchOff={switchOff('streak')} />,
  },
  {
    name: 'WeeklySummary',
    subject: weeklySummarySubject({ xp }),
    body: (
      <WeeklySummary
        dates="{{dates}}"
        days={days}
        xp={xp}
        newLines="{{newLines}}"
        ready="{{ready}}"
        week={week}
        switchOff={switchOff('week')}
      />
    ),
  },
  {
    name: 'BeenAway',
    subject: beenAwaySubject(),
    body: <BeenAway lithuanian="{{lithuanian}}" english="{{english}}" switchOff={switchOff('away')} />,
  },
];

/** The text version writes titles in capitals otherwise. */
const title = { selector: 'h1', options: { uppercase: false } };

/** Every email as the files that the API reads. */
export const renderEmails = () => Promise.all(emails.map(renderEmail));

async function renderEmail({
  name,
  subject,
  body: email,
}: {
  name: string;
  subject: string;
  body: ReactElement;
}) {
  const body = <EmailName value={name}>{email}</EmailName>;
  const [html, text] = await Promise.all([
    render(body).then(pretty),
    render(body, { plainText: true, htmlToTextOptions: { wordwrap: false, selectors: [title] } }),
  ]);
  return { name, files: { 'subject.txt': subject, 'body.html': html.trim(), 'body.txt': text } };
}
