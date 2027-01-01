import { Link } from '@tanstack/react-router';
import { type EmailChoices, useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Group, GroupIcon } from '@/ui/Group';
import type { IconName } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { SwitchRow } from '@/ui/SwitchRow';
import { StepPage } from './FormPage';
import { arePasskeysOffered, SignInButtons, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';
import { useEmails } from './useEmails';

const TITLE = 'Notifications';

const KINDS: { kind: keyof EmailChoices; title: string; detail: string; name: IconName; colour: string }[] = [
  {
    kind: 'streakReminder',
    title: 'Streak reminder',
    detail: 'In the evening, before it ends',
    name: 'star',
    colour: 'bg-level-1',
  },
  {
    kind: 'weeklySummary',
    title: 'Weekly summary',
    detail: 'On Mondays, if you practised',
    name: 'book',
    colour: 'bg-level-2',
  },
  {
    kind: 'beenAway',
    title: 'After a break',
    detail: 'After two weeks away',
    name: 'home',
    colour: 'bg-level-3',
  },
];

type Props = { onBack: () => void };

/** The emails that people can switch on. The link in the welcome email leads here, so they may have to sign in first. */
export function NotificationsPage({ onBack }: Props) {
  const service = useAccountService();
  const account = useAccount();
  useTitle(TITLE);
  if (!service || account === 'failed') return <NoConnection onBack={onBack} />;
  if (!account) return <StepPage onBack={onBack} />;
  if (account.learner && account.waysToSignIn.length)
    return <Choices key={account.learner} learner={account.learner} onBack={onBack} />;
  const ways = waysOffered(account);
  if (arePasskeysOffered(account, service)) ways.push('passkey');
  return (
    <StepPage
      title={TITLE}
      detail="We can remind you by email. Sign in first, so that we know where to send it."
      onBack={onBack}
      footer={<SignInButtons ways={ways} returnTo="/settings/notifications" />}
    />
  );
}

const NoConnection = ({ onBack }: Props) => (
  <StepPage
    title={TITLE}
    detail="There’s no connection right now, so your choices can’t be shown."
    onBack={onBack}
  />
);

function Choices({ learner, onBack }: Props & { learner: string }) {
  const { emails, problem, change } = useEmails(learner);
  if (emails === 'failed') return <NoConnection onBack={onBack} />;
  if (!emails) return <StepPage onBack={onBack} />;
  if (!emails.address)
    return (
      <StepPage
        title={TITLE}
        detail="Google didn’t confirm your address, so we can’t send you reminders. In the settings, you can add another one."
        onBack={onBack}
        footer={
          <Button asChild>
            <Link to="/settings/sign-in">Go to the settings</Link>
          </Button>
        }
      />
    );
  return (
    <StepPage
      title={TITLE}
      detail={
        <>
          We send these to <b className="text-ink">{emails.address}</b>. Each one has a link to switch it off.
        </>
      }
      onBack={onBack}
    >
      <div className="flex flex-col gap-4">
        <Group title="Emails">
          {KINDS.map(({ kind, name, colour, ...row }) => (
            <SwitchRow
              key={kind}
              {...row}
              icon={<GroupIcon name={name} colour={colour} />}
              on={emails.choices[kind]}
              onChange={(on) => change({ [kind]: on })}
            />
          ))}
        </Group>
        {problem && <Problem>{problem}</Problem>}
      </div>
    </StepPage>
  );
}
