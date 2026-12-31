import { type ReactNode, useEffect, useRef } from 'react';
import { StepPage } from '@/account/FormPage';
import { useAccount } from '@/account/useAccount';
import { useProgress } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { TextLink } from '@/ui/TextLink';

/** Somebody has to read what arrives here. */
const CONTACT = 'gandrius@povilaskirna.com';

/** Has to stay true: change it together with what the API saves, and with the date. */
export function PrivacyPage({ onBack }: { onBack: () => void }) {
  const { learner } = useProgress().progress;
  const account = useAccount();
  const isGuest = account && account !== 'failed' && !account.waysToSignIn.length;
  const heading = useRef<HTMLHeadingElement>(null);
  useTitle('What we save');
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <StepPage onBack={onBack}>
      <header className="flex flex-col gap-3">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-3xl leading-[1.1] font-extrabold outline-none wrap-anywhere"
        >
          What we save
        </h1>
        <p className="text-lg leading-normal">
          What Gandrius saves about you, why, and how to have it erased. We show no ads and sell nothing. No
          other company follows what you do here.
        </p>
        <p className="text-muted">Last changed on 31 December 2026</p>
      </header>

      <Part title="While you learn">
        <List>
          <li>
            Your answers: the line, the step and the version of the course it was in, what you picked or
            typed, whether it was right, and when
          </li>
          <li>
            The lessons you finished, what turned to gold, your XP, your hearts, when each word comes back,
            and the words you say you know
          </li>
          <li>Your settings, and what you said on your first visit</li>
          <li>
            The mistakes you report: the line, what’s wrong, when, and which answer it was about, but not who
            you are
          </li>
        </List>
        <p>
          All of it belongs to a random number, not to your name. What you type is saved as you typed it, up
          to 200 letters, so leave out anything private. The page of a word and the one of an ending show you
          your last mistakes.
        </p>
      </Part>

      <Part title="If you sign in">
        <p>
          From Google we get a number that stands for your account there, and your email address. We don’t get
          your password, and we don’t ask for your name or picture. We use the address to write to you about
          your account, for the reminders that you switch on, and to find the same account when you sign in
          with a code.
        </p>
        <p>
          If you sign in with a code, we keep the address that gets it, because it’s how we know you. We also
          keep a scrambled form of the address and of your IP address for about a day, so that nobody can have
          codes sent without end.
        </p>
        <p>
          If you add a passkey, we keep its public half, the browser that made it, and when. Your face, finger
          or PIN stay on your phone or computer, and we never see them.
        </p>
        <p>
          If you add an authenticator app, we keep the key that it has and your recovery codes, encrypted,
          until you switch it off.
        </p>
        <p>
          If you switch a reminder on, we keep which one and since when, on which days we sent one, and your
          time zone, so that it comes at the right time and only once. Without any reminders, we don’t keep
          your time zone.
        </p>
        <p>
          The few people who run Gandrius can find your account by its address. They see the address, how you
          sign in, since when you’ve been learning and when you were last here, but not what you answered.
        </p>
        <p>
          If you’re one of them, the others see your name next to what you changed, heard or released, and the
          notes that you wrote. When you’re erased, your name goes and the changes and notes stay, so leave
          out anything private.
        </p>
        <p>
          We count how often each of our emails is sent and how often its links are used, but not by whom.
        </p>
      </Part>

      <Part title="Why">
        <p>
          To give you your progress back and to bring each word back in time. We also look at everyone’s
          answers together, to find exercises that are too hard or wrong, and at whether reminders help people
          to practise.
        </p>
        <p>
          In legal words: we need the first to give you the app, the second is our legitimate interest, and we
          only send reminders with your consent. You can switch them off at any time.
        </p>
      </Part>

      <Part title="In your browser">
        <p>
          One cookie says which progress is yours. While you sign in there’s a second one, for a few minutes,
          and the browser remembers the address that you typed. Your browser also keeps a copy of your
          progress, and a key that finds it again. The app can’t work without these, so we don’t ask about
          them.
        </p>
      </Part>

      <Part title="Where it is">
        <p>
          On servers in Frankfurt, Germany. Vercel runs the app there and Neon the database. Our emails go out
          through Resend. All three are American companies that work for us. Like every website, ours sees
          your IP address when you visit. We don’t save it with your progress.
        </p>
      </Part>

      <Part title="How long, and how to have it erased">
        <p>
          We keep it until you ask us to erase it. If you delete your account in the settings, you’re signed
          out everywhere and your progress is put away. If you sign in again, it’s back. Progress without an
          account is put away after a year without a visit, and is back when you are. What is put away still
          counts when we look at everyone’s answers together.
        </p>
        <p>
          To have everything erased for good, write to us. We do it within a month. Only a scrambled form of
          your browser’s key stays, so that an old browser can’t bring anything back. Mistakes you reported
          stay too, without what you answered. So does a wrong answer that at least three people gave, once
          we’ve decided whether it’s right, but not who gave it.
        </p>
        {learner && isGuest && (
          <p>
            You don’t have an account, so we can’t find you by an email address. Send us this number instead,
            which your progress is saved under:{' '}
            <code className="font-sans font-semibold wrap-anywhere">{learner}</code>
          </p>
        )}
      </Part>

      <Part title="Your rights">
        <p>
          You can also ask for a copy, have a mistake corrected, or object to what we do with your answers. If
          you think we handle something wrong, you can complain to the data protection authority of your
          country.
        </p>
      </Part>

      <Part title="Who we are">
        <p>
          Gandrius is made by Povilas Kirna. Write to{' '}
          <TextLink href={`mailto:${CONTACT}`}>{CONTACT}</TextLink>.
        </p>
      </Part>
    </StepPage>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 leading-normal">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted">{children}</ul>;
}
