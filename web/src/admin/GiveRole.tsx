import { type FormEvent, useId, useState } from 'react';
import { type FoundPerson, findPeople, PanelClosed, type Role } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { Field } from './Field';
import { Initial } from './Initial';
import { RoleField, WHAT } from './RoleField';
import { useAdmin } from './useAdmin';
import type { PeopleActions } from './usePeople';
import { dayOf, whenWas } from './words';

/** As many letters as the server takes. */
export const MAX_NAME = 40;
export const ROLES: Record<Role, string> = { editor: 'an editor', admin: 'an admin' };

/** Finds an account by its address, and makes its owner an editor or an admin. */
export function GiveRole({ people }: { people: PeopleActions }) {
  const id = useId();
  const wide = useIsWide();
  const { close } = useAdmin();
  const [address, setAddress] = useState('');
  const [found, setFound] = useState<FoundPerson[] | 'failed' | null>(null);
  const [isLooking, setLooking] = useState(false);
  const [news, setNews] = useState<string | null>(null);

  async function find(event: FormEvent) {
    event.preventDefault();
    if (!address.trim() || isLooking) return;
    setLooking(true);
    setFound(null);
    setNews(null);
    people.forget();
    void people.checkSignIn();
    try {
      setFound(await findPeople(address));
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setFound('failed');
    }
    setLooking(false);
  }

  function onGiven(name: string, role: Role) {
    setFound(null);
    setAddress('');
    setNews(`${name} is ${ROLES[role]} now. They get an email about it, and so does every admin.`);
  }

  return (
    <Card>
      <CardTitle>Give someone a role</CardTitle>
      <p className="text-muted">They need an account first, with a passkey or an authenticator app.</p>
      <form className="flex gap-3 max-lg:flex-col max-lg:gap-4 lg:items-end" onSubmit={find}>
        <div className="lg:flex-1">
          <Field id={`${id}-address`} label="Their whole email address">
            <Input
              id={`${id}-address`}
              type="email"
              autoComplete="off"
              value={address}
              onChange={({ target }) => setAddress(target.value)}
            />
          </Field>
        </div>
        <Button
          type="submit"
          variant="secondary"
          size={wide ? 'side' : undefined}
          disabled={isLooking || !address.trim()}
        >
          Find them
        </Button>
      </form>
      {found === 'failed' && <Problem>That didn’t work. Try again.</Problem>}
      {Array.isArray(found) && !found.length && (
        <p role="status">
          Nobody has an account with this address. They may have signed up with another one.
        </p>
      )}
      {news && (
        <p role="status" className="font-semibold text-right-ink">
          {news}
        </p>
      )}
      {Array.isArray(found) &&
        found.map((person) => <Found key={person.learner} {...{ person, people, onGiven }} />)}
    </Card>
  );
}

type FoundProps = {
  person: FoundPerson;
  people: PeopleActions;
  onGiven: (name: string, role: Role) => void;
};

function Found({ person, people, onGiven }: FoundProps) {
  const id = useId();
  const wide = useIsWide();
  const [name, setName] = useState(person.name ?? '');
  const [role, setRole] = useState<Role>('editor');
  const { isBusy, problem } = people;
  const [address = 'No address', ...others] = person.addresses;
  const keys = [person.hasPasskey && 'a passkey', person.hasTwoSteps && 'an authenticator app'].filter(
    Boolean,
  );
  const give = (
    <Button type="submit" size={wide ? 'side' : undefined} disabled={isBusy || !name.trim()}>
      Make {ROLES[role]}
    </Button>
  );
  return (
    <section aria-label={address} className="flex flex-col mt-1.5 gap-4 border-t-2 border-line pt-5 lg:gap-5">
      <div className="flex gap-3.5">
        <Initial of={person.learner} name={person.name ?? address} />
        <div className="min-w-0 leading-snug wrap-anywhere">
          <b className="block text-lg">{address}</b>
          {others.map((other) => (
            <span key={other} className="block">
              {other}
            </span>
          ))}
          <span className="block text-muted">
            Learning since {dayOf(person.learningSince)}, last here {whenWas(person.lastSeenAt)}.
            {keys.length > 0 && ` Has ${keys.join(' and ')}.`}
          </span>
        </div>
      </div>
      {person.role ? (
        <p>
          {person.name} is {ROLES[person.role]} already. You can change that in the list below.
        </p>
      ) : keys.length ? (
        <form
          className="flex flex-col gap-4 lg:gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (isBusy || !name.trim()) return;
            if (await people.give(person.learner, name, role)) onGiven(name.trim(), role);
          }}
        >
          <div className="flex gap-4 max-lg:flex-col lg:items-end lg:gap-3">
            <div className="lg:flex-1">
              <Field id={`${id}-name`} label="Name that the others see">
                <Input
                  id={`${id}-name`}
                  maxLength={MAX_NAME}
                  autoComplete="off"
                  value={name}
                  onChange={({ target }) => setName(target.value)}
                />
              </Field>
            </div>
            <div className="lg:w-45">
              <RoleField role={role} onChange={setRole} describedBy={`${id}-what`} />
            </div>
            {wide && give}
          </div>
          <p id={`${id}-what`} className="text-sm text-muted max-lg:-mt-2.5">
            {WHAT[role]}
          </p>
          {problem && problem !== 'sign-in-again' && <Problem>{problem}</Problem>}
          {!wide && give}
        </form>
      ) : (
        <p>
          They have neither a passkey nor an authenticator app. They can add one in their settings, and then
          it works.
        </p>
      )}
    </section>
  );
}
