import { Link } from '@tanstack/react-router';
import { TextLink } from '@/ui/TextLink';
import { List, LongRead, Part } from './LongRead';

const REPOSITORY = 'https://github.com/PovilasKirna/Gandrius';

/** Has to fit the licences in the README and what the app does: change it together with those, and with the date. */
export function TermsPage({ onBack }: { onBack: () => void }) {
  return (
    <LongRead
      title="Terms of use"
      intro="What you can expect from Gandrius, and what we ask of you. By using Gandrius, you agree to this."
      changed="1 January 2027"
      onBack={onBack}
    >
      <Part title="What Gandrius is">
        <p>
          A free website to learn Lithuanian. It’s a personal project, not a company or a school, and it isn’t
          connected to Duolingo.
        </p>
        <p>
          We keep working on it, so lessons and pages can change or go. The site can be away for a while, and
          one day it may stop. If we know that in time, we’ll say so on the site.
        </p>
      </Part>

      <Part title="The lessons can be wrong">
        <p>
          There can be mistakes in the lessons, and the voices are made by a computer, so a sound or a stress
          can be wrong too. Our levels aren’t an official certificate. For an exam, a contract or anything
          else that matters, ask someone who knows.
        </p>
        <p>
          If you find a mistake, please report it in the lesson. We may use what you send us to make the
          course better, without paying for it.
        </p>
      </Part>

      <Part title="Your account">
        <p>
          You can learn without an account. If you make one, look after your email, your passkeys and your
          recovery codes, because whoever has them may get in. If you use two-step sign-in and lose your
          authenticator app, your recovery codes and every passkey, even we can’t let you back in.
        </p>
        <p>
          You can delete your account in the settings at any time. What we keep about you, and how to have it
          erased, is under{' '}
          <TextLink asChild>
            <Link to="/privacy">What we save</Link>
          </TextLink>
          .
        </p>
      </Part>

      <Part title="What we ask of you">
        <List>
          <li>
            Don’t try to get into other people’s accounts, or into parts of the site that aren’t for you
          </li>
          <li>Don’t try to break the site, or use it so heavily that it gets slow for others</li>
          <li>Don’t send us anything that’s against the law</li>
        </List>
        <p>
          We can close the account of someone who does. If you find a hole in our security, please write to us
          before you tell others.
        </p>
      </Part>

      <Part title="What you may use">
        <List>
          <li>The code is open. If you run a changed version for others, share its source</li>
          <li>
            You may share and change the lessons and the drawings of the words, with credit and under the same
            licence, but not for profit
          </li>
          <li>The recordings are made with ElevenLabs. Use them with credit, and not for profit</li>
          <li>The name Gandrius and the stork are ours. Please don’t use them for something of your own</li>
        </List>
        <p>
          The exact licences are{' '}
          <TextLink href={`${REPOSITORY}#licences-and-credits`}>with the source code</TextLink>. If they say
          something else than this page, the licences count.
        </p>
      </Part>

      <Part title="If something goes wrong">
        <p>
          We do our best, but we can’t promise that Gandrius always works, has no mistakes or never loses your
          progress. As far as the law allows, we aren’t responsible for what you lose by using it.
        </p>
        <p>
          That never takes away the rights that the law gives you, such as your rights as a consumer. It also
          doesn’t cover harm that we do on purpose or by being grossly careless.
        </p>
      </Part>

      <Part title="Which law applies">
        <p>
          Dutch law applies to these terms. If you live in another country and its law protects you better as
          a consumer, you keep that protection.
        </p>
      </Part>

      <Part title="When this changes">
        <p>
          We change the date at the top when we change these terms. If you don’t agree with them, please stop
          using Gandrius. You can delete your account first.
        </p>
      </Part>
    </LongRead>
  );
}
