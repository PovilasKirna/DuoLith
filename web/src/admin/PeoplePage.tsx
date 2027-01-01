import { useRef, useState } from 'react';
import type { People, PersonWithRole, Right } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { Button } from '@/ui/Button';
import { Dialog, DialogContent } from '@/ui/Dialog';
import { Icon } from '@/ui/Icon';
import { AdminHeader } from './AdminFrame';
import { ChangeRole } from './ChangeRole';
import { GiveRole } from './GiveRole';
import { Initial } from './Initial';
import { SignInFirst } from './SignInFirst';
import { useAdmin } from './useAdmin';
import { type PeopleActions, usePeople } from './usePeople';
import { capital, dayOf, whenWas } from './words';

const RIGHTS: Record<Right, string> = {
  'check-lines': 'Check lines and their sound',
  'edit-course': 'Change the course',
  'decide-answers': 'Decide on wrong answers',
  'see-insights': 'See the insights',
  'make-recordings': 'Make and choose recordings',
  release: 'Release, and go back',
  'manage-people': 'See accounts, and give roles',
  'see-history': 'See the whole history',
  'use-claude': 'Let Claude work on the course',
};

/** Who can get into the panel, and what they may do. */
export function PeoplePage() {
  const people = usePeople();
  const { loaded } = people;
  const [changing, setChanging] = useState<PersonWithRole | null>(null);
  const [news, setNews] = useState<string | null>(null);
  const pressed = useRef<HTMLElement>(null);
  useTitle('People');
  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => void people.load()} />;

  const mustSignIn = people.problem === 'sign-in-again';
  const close = () => {
    setChanging(null);
    people.forget();
  };
  return (
    <div className="flex flex-1 flex-col gap-7 px-5 pt-4 pb-10 lg:gap-8 lg:px-8 lg:pt-7.5">
      <AdminHeader title="People" detail="Who can get in here, and what they may do." />
      <GiveRole people={people} />
      <section aria-labelledby="with-role" className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="with-role" className="text-lg font-bold">
            Editors and admins
          </h2>
          <p className="text-muted">
            {loaded.people.length === 1 ? 'One person' : `${loaded.people.length} people`}
          </p>
        </div>
        {news && (
          <p role="status" className="font-semibold text-right-ink">
            {news}
          </p>
        )}
        <PeopleTable
          people={loaded.people}
          onChange={(person, button) => {
            pressed.current = button;
            people.forget();
            void people.checkSignIn();
            setNews(null);
            setChanging(person);
          }}
        />
      </section>
      <RolesTable roles={loaded.roles} />
      <Dialog open={!!changing || mustSignIn} onOpenChange={(isOpen) => !isOpen && close()}>
        <DialogContent uninvited returnTo={changing ? pressed : undefined} aria-describedby={undefined}>
          {mustSignIn ? (
            <SignInFirst to="change who may do what" />
          ) : (
            changing && <Change {...{ person: changing, people, close, setNews }} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type ChangeProps = {
  person: PersonWithRole;
  people: PeopleActions;
  close: () => void;
  setNews: (news: string) => void;
};

const Change = ({ person, people, close, setNews }: ChangeProps) => (
  <ChangeRole
    person={person}
    people={people}
    onDone={(news) => {
      close();
      setNews(news);
    }}
  />
);

type TableProps = {
  people: PersonWithRole[];
  onChange: (person: PersonWithRole, button: HTMLElement) => void;
};

function PeopleTable({ people, onChange }: TableProps) {
  const { me } = useAdmin();
  const wide = useIsWide();
  return (
    <table className="w-full border-collapse text-left">
      <thead className="border-b-2 border-line text-sm text-muted max-lg:sr-only">
        <tr>
          <th className="py-2 pr-4 font-semibold">Who</th>
          <th className="py-2 pr-4 font-semibold">Role</th>
          <th className="py-2 pr-4 font-semibold">Since</th>
          <th className="py-2 pr-4 font-semibold">Last here</th>
          <th className="py-2">
            <span className="sr-only">Change</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {people.map((person) => {
          const since = `${dayOf(person.since)}${person.givenBy ? `, by ${person.givenBy}` : ''}`;
          const lastHere = person.lastHereAt ? capital(whenWas(person.lastHereAt)) : 'Not yet';
          return (
            <tr key={person.learner} className="border-b-2 border-line last:border-0">
              <th scope="row" className="py-3.5 pr-4 font-normal">
                <span className="flex items-center gap-3">
                  <Initial of={person.learner} name={person.name} />
                  <span className="min-w-0 leading-snug wrap-anywhere">
                    <b className="block">{person.name}</b>
                    <span className="block text-sm text-muted">{person.addresses.join(', ')}</span>
                    {!wide && (
                      <span className="block text-sm">
                        {capital(person.role)} since {since}.{' '}
                        {person.lastHereAt ? `Last here ${whenWas(person.lastHereAt)}` : 'Not here yet'}
                      </span>
                    )}
                  </span>
                </span>
              </th>
              <td className="py-3.5 pr-4 max-lg:hidden">{wide && capital(person.role)}</td>
              <td className="py-3.5 pr-4 max-lg:hidden">{wide && since}</td>
              <td className="py-3.5 pr-4 max-lg:hidden">{wide && lastHere}</td>
              <td className="w-px py-3.5 text-right whitespace-nowrap">
                {person.learner === me.learner ? (
                  <span className="px-2 text-muted">You</span>
                ) : (
                  <Button
                    variant={wide ? 'secondary' : 'link'}
                    size={wide ? 'side' : 'sm'}
                    onClick={({ currentTarget }) => onChange(person, currentTarget)}
                  >
                    Change <span className="sr-only">{person.name}</span>
                  </Button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function RolesTable({ roles }: Pick<People, 'roles'>) {
  return (
    <section aria-labelledby="roles" className="flex flex-col gap-2">
      <h2 id="roles" className="text-lg font-bold">
        Who may do what
      </h2>
      <table className="w-full border-collapse text-left">
        <thead className="border-b-2 border-line text-sm text-muted">
          <tr>
            <td />
            {roles.map(({ role }) => (
              <th key={role} scope="col" className="w-[24%] py-2 font-semibold">
                {capital(role)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.keys(RIGHTS) as Right[]).map((right) => (
            <tr key={right} className="border-b-2 border-line last:border-0">
              <th scope="row" className="py-3 pr-4 leading-snug font-semibold">
                {RIGHTS[right]}
              </th>
              {roles.map(({ role, rights }) => (
                <td key={role} className="py-3">
                  {rights.includes(right) ? (
                    <span className="flex items-center gap-1.5 text-right-ink">
                      <Icon name="check" size={18} weight={3} />
                      Yes
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-muted">
                      <Icon name="x" size={18} weight={3} />
                      No
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
